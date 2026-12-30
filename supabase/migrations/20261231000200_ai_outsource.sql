-- =====================================================================
-- SLASH: News Outsource Agent (5th agent, "master AI desk")
-- Picks India / world news from public feeds in any language, reads the
-- sources, verifies them against each other, writes the story in SLASH
-- style in each configured edition and — only when every safety gate
-- passes and auto-publish is switched on — publishes it itself.
--
-- It runs as a dedicated bot account with the role `ai_desk` (no service
-- key). Row Level Security plus the guard below keep that account in a box:
-- * it can only create / change its own AI-labelled stories
-- * it can publish only while site_settings.ai_outsource.mode = 'auto'
-- * it can publish at most daily_publish_cap stories per IST day
-- * it can never feature, mark breaking, or publish sponsored content
-- =====================================================================

-- Articles: AI label (shown to readers) and the verification report
alter table public.articles
  add column if not exists is_ai_generated boolean not null default false,
  add column if not exists ai_verification jsonb;

create or replace view public.live_articles with (security_invoker = true) as
  select a.id, a.translation_group, a.language_code, a.slug, a.headline, a.subheadline, a.summary,
         a.body, a.byline, a.cover_image_url, a.cover_caption, a.cover_credit, a.article_type,
         a.category_id, a.location_id, a.is_breaking, a.is_featured, a.is_sponsored,
         a.source_attribution, a.tags, a.seo_title, a.seo_description, a.published_at,
         a.first_published_at, a.updated_at, a.corrections,
         coalesce(s.view_count, 0) as view_count,
         a.is_editors_pick, a.video_url, a.gallery, a.fact_check, a.author_id,
         a.is_retracted, a.retraction_note,
         a.is_ai_generated
    from public.articles a
    left join public.article_stats s on s.article_id = a.id
   where public.article_is_live(a.status, a.scheduled_for);

-- Role + permission
insert into public.permissions(code, module, name, description, sort_order) values
  ('ai.outsource', 'AI agents', 'Run the News Outsource Agent', 'Pick, verify, write and (when allowed) publish news from outside sources', 97)
on conflict (code) do nothing;

insert into public.roles(code, name, description, department, rank, requires_mfa, is_system) values
  ('ai_desk', 'AI News Desk (bot)', 'Automated account used only by the News Outsource Agent. Never give it to a person.', 'newsroom', 18, false, true)
on conflict (code) do nothing;

insert into public.role_permissions(role_code, permission_code, granted_by)
select 'ai_desk', p, null from unnest(array['newsroom.access','articles.create','articles.view_all','articles.publish','ai.use','ai.outsource']) as p
on conflict do nothing;
insert into public.role_permissions(role_code, permission_code, granted_by)
values ('super_admin', 'ai.outsource', null) on conflict do nothing;

alter table public.ai_runs drop constraint if exists ai_runs_agent_check;
alter table public.ai_runs add constraint ai_runs_agent_check check (agent in ('newsroom','language_media','editor','growth','outsource'));

-- Settings (Super Admin edits them on the AI Desk)
insert into public.site_settings(key, value) values ('ai_outsource', $json${
  "mode": "review",
  "primary_language": "hi",
  "languages": ["hi", "en"],
  "stories_per_run": 3,
  "daily_publish_cap": 20,
  "min_independent_sources": 2,
  "topics": ["Bihar", "India", "World"],
  "feeds": [
    "https://feeds.bbci.co.uk/hindi/rss.xml",
    "https://feeds.bbci.co.uk/news/world/rss.xml",
    "https://www.thehindu.com/news/national/feeder/default.rss",
    "https://indianexpress.com/section/india/feed/",
    "https://www.aljazeera.com/xml/rss/all.xml",
    "https://news.un.org/feed/subscribe/en/news/all/rss.xml",
    "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3"
  ],
  "never_auto_publish": ["crime involving children", "sexual violence", "communal or caste violence", "elections and voting", "court cases sub judice", "deaths of named private individuals", "health advice", "stock tips"]
}$json$::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Items seen in feeds (so the same story is never picked twice)
-- ---------------------------------------------------------------------
create table public.outsource_items (
  id             uuid primary key default gen_random_uuid(),
  url            text not null unique check (url ~ '^https?://' and length(url) <= 2000),
  title          text not null check (length(title) <= 500),
  source_name    text check (length(source_name) <= 200),
  source_domain  text check (length(source_domain) <= 200),
  feed           text check (length(feed) <= 2000),
  language       text check (length(language) <= 20),
  published_at   timestamptz,
  status         text not null default 'seen' check (status in ('seen','picked','published','review','rejected','failed')),
  article_id     uuid references public.articles(id) on delete set null,
  note           text check (length(note) <= 1000),
  created_at     timestamptz not null default now()
);
create index outsource_items_created_idx on public.outsource_items(created_at desc);
create index outsource_items_status_idx  on public.outsource_items(status, created_at desc);

alter table public.outsource_items enable row level security;
create policy "outsource items read"   on public.outsource_items for select to authenticated
  using ((select public.has_permission('ai.outsource')) or (select public.has_permission('ai.manage')));
create policy "outsource items insert" on public.outsource_items for insert to authenticated
  with check ((select public.has_permission('ai.outsource')));
create policy "outsource items update" on public.outsource_items for update to authenticated
  using ((select public.has_permission('ai.outsource'))) with check ((select public.has_permission('ai.outsource')));
revoke all on public.outsource_items from anon;
grant select, insert, update on public.outsource_items to authenticated;

-- ---------------------------------------------------------------------
-- The box around the bot account (runs before articles_guard: alphabetical)
-- ---------------------------------------------------------------------
create or replace function public.articles_ai_desk_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_role text;
  v_cfg  jsonb;
  v_today int;
begin
  if not public.is_client_request() then return new; end if;
  select p.role into v_role from public.profiles p where p.id = auth.uid();
  if v_role is distinct from 'ai_desk' then
    -- People may not pass a story off as AI-verified, nor hide the label of an AI story they did not rewrite.
    if tg_op = 'INSERT' then new.is_ai_generated := false; new.ai_verification := null;
    elsif new.ai_verification is distinct from old.ai_verification then
      raise exception 'The AI verification report cannot be edited';
    elsif old.is_ai_generated and not new.is_ai_generated and not public.can_publish() then
      raise exception 'Only an editor with publishing rights can remove the AI label';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and old.author_id <> auth.uid() then
    raise exception 'The AI desk can only change its own stories';
  end if;
  new.author_id := auth.uid();
  new.is_ai_generated := true;
  new.is_featured := false;
  new.is_breaking := false;
  new.is_editors_pick := false;
  if new.is_sponsored or new.article_type = 'sponsored' then raise exception 'The AI desk cannot publish sponsored content'; end if;

  if new.status in ('published','scheduled') and (tg_op = 'INSERT' or old.status not in ('published','scheduled')) then
    select value into v_cfg from public.site_settings where key = 'ai_outsource';
    if coalesce(v_cfg->>'mode', 'off') <> 'auto' then
      raise exception 'Auto-publish is switched off for the AI desk';
    end if;
    select count(*) into v_today from public.articles a
     where a.author_id = auth.uid() and a.first_published_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
    if v_today >= coalesce((v_cfg->>'daily_publish_cap')::int, 20) then
      raise exception 'Daily auto-publish limit reached';
    end if;
  end if;
  return new;
end $$;
create trigger articles_ai_desk_guard before insert or update on public.articles
  for each row execute function public.articles_ai_desk_guard();
revoke execute on function public.articles_ai_desk_guard() from public, anon, authenticated;
