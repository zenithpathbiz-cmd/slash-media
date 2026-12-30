-- =====================================================================
-- SLASH Phase 2: public news portal
-- homepage sections (CMS-configurable), SLASH verticals, richer story
-- templates (fact-check, video, gallery), editor's picks, author pages,
-- location hierarchy queries, trending topics, filtered search,
-- slug redirects and newsletter sign-ups.
-- =====================================================================

-- ---------------------------------------------------------------------
-- New permissions
-- ---------------------------------------------------------------------
insert into public.permissions(code, module, name, description, sort_order) values
  ('homepage.manage',    'Website',  'Manage homepage',      'Arrange homepage sections and editor''s picks', 75),
  ('subscribers.view',   'Audience', 'View subscribers',     'See and export newsletter subscribers',         76)
on conflict (code) do nothing;
insert into public.role_permissions(role_code, permission_code, granted_by)
select r, p, null from (values
  ('super_admin','homepage.manage'),('editor_in_chief','homepage.manage'),('managing_editor','homepage.manage'),('news_editor','homepage.manage'),
  ('super_admin','subscribers.view'),('editor_in_chief','subscribers.view'),('managing_editor','subscribers.view'),('social_media_manager','subscribers.view')
) as v(r, p) on conflict do nothing;

-- ---------------------------------------------------------------------
-- Articles: new story types and template fields
-- ---------------------------------------------------------------------
alter table public.articles drop constraint if exists articles_article_type_check;
alter table public.articles add constraint articles_article_type_check check (article_type in (
  'news','breaking','live','interview','fact_check','opinion','explainer','ground_report','sponsored','long_form',
  'photo_story','video','podcast','documentary'));

alter table public.articles
  add column if not exists is_editors_pick boolean not null default false,
  add column if not exists video_url text check (video_url is null or video_url ~ '^https://(www\.)?(youtube\.com|youtu\.be|m\.youtube\.com)/'),
  add column if not exists gallery jsonb not null default '[]'::jsonb check (jsonb_typeof(gallery) = 'array' and jsonb_array_length(gallery) <= 40),
  add column if not exists fact_check jsonb check (fact_check is null or (fact_check ? 'verdict' and fact_check->>'verdict' in ('true','mostly_true','misleading','false','unverified')));

-- Only publishers may set Editor's Pick (runs after articles_guard)
create or replace function public.articles_pick_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_request() and not public.has_permission('homepage.manage') and not public.can_publish() then
    new.is_editors_pick := case when tg_op = 'UPDATE' then old.is_editors_pick else false end;
  end if;
  return new;
end $$;
create trigger articles_pick_guard before insert or update on public.articles
  for each row execute function public.articles_pick_guard();
revoke execute on function public.articles_pick_guard() from public, anon, authenticated;

-- Public view gains the new fields (columns appended at the end)
create or replace view public.live_articles with (security_invoker = true) as
  select a.id, a.translation_group, a.language_code, a.slug, a.headline, a.subheadline, a.summary,
         a.body, a.byline, a.cover_image_url, a.cover_caption, a.cover_credit, a.article_type,
         a.category_id, a.location_id, a.is_breaking, a.is_featured, a.is_sponsored,
         a.source_attribution, a.tags, a.seo_title, a.seo_description, a.published_at,
         a.first_published_at, a.updated_at, a.corrections,
         coalesce(s.view_count, 0) as view_count,
         a.is_editors_pick, a.video_url, a.gallery, a.fact_check, a.author_id
    from public.articles a
    left join public.article_stats s on s.article_id = a.id
   where public.article_is_live(a.status, a.scheduled_for);

create index if not exists articles_tags_idx on public.articles using gin (tags);
create index if not exists articles_type_idx on public.articles (language_code, article_type, published_at desc);

-- ---------------------------------------------------------------------
-- Homepage sections (configurable from the newsroom)
-- ---------------------------------------------------------------------
create table public.homepage_sections (
  id             uuid primary key default gen_random_uuid(),
  language_code  text references public.languages(code) on delete cascade,  -- null = every edition
  position       int not null default 100,
  section_type   text not null check (section_type in ('lead','latest','category','story_type','tag','location','vertical',
                                                         'most_read','editors_picks','trending_topics','districts','tip_promo','newsletter')),
  title          jsonb not null default '{}'::jsonb,
  filter_value   text,
  layout         text not null default 'grid' check (layout in ('grid','list','strip','feature')),
  item_limit     int not null default 4 check (item_limit between 1 and 24),
  is_active      boolean not null default true,
  updated_at     timestamptz not null default now(),
  updated_by     uuid default auth.uid()
);
create index homepage_sections_order_idx on public.homepage_sections(language_code, position);

insert into public.homepage_sections(language_code, position, section_type, title, filter_value, layout, item_limit) values
  (null, 10,  'lead',            '{}', null, 'feature', 3),
  (null, 20,  'trending_topics', '{"hi":"ट्रेंडिंग","en":"Trending","ur":"ٹرینڈنگ"}', null, 'strip', 10),
  (null, 30,  'latest',          '{"hi":"ताज़ा ख़बरें","en":"Latest News","ur":"تازہ خبریں"}', null, 'grid', 9),
  (null, 40,  'most_read',       '{"hi":"सबसे ज़्यादा पढ़ी गईं","en":"Most Read","ur":"سب سے زیادہ پڑھی گئی"}', null, 'list', 5),
  (null, 50,  'editors_picks',   '{"hi":"संपादक की पसंद","en":"Editor''s Picks","ur":"ایڈیٹر کی پسند"}', null, 'strip', 4),
  (null, 60,  'districts',       '{"hi":"ज़िलेवार ख़बरें","en":"District News","ur":"ضلع وار خبریں"}', null, 'strip', 14),
  (null, 70,  'category',        '{}', 'bihar', 'grid', 4),
  (null, 80,  'story_type',      '{"hi":"स्लैश ग्राउंड","en":"SLASH Ground","ur":"سلیش گراؤنڈ"}', 'ground_report', 'feature', 3),
  (null, 90,  'story_type',      '{"hi":"फ़ैक्ट चेक","en":"Fact Check","ur":"فیکٹ چیک"}', 'fact_check', 'grid', 4),
  (null, 100, 'category',        '{}', 'politics', 'grid', 4),
  (null, 110, 'story_type',      '{"hi":"वीडियो","en":"Video","ur":"ویڈیو"}', 'video', 'strip', 4),
  (null, 120, 'story_type',      '{"hi":"विचार","en":"Opinion","ur":"رائے"}', 'opinion', 'list', 4),
  (null, 130, 'story_type',      '{"hi":"समझिए","en":"Explainers","ur":"وضاحت"}', 'explainer', 'grid', 4),
  (null, 140, 'tip_promo',       '{}', null, 'feature', 1),
  (null, 150, 'category',        '{}', 'agriculture', 'grid', 4),
  (null, 160, 'category',        '{}', 'sports', 'grid', 4),
  (null, 170, 'category',        '{}', 'entertainment', 'grid', 4);

-- ---------------------------------------------------------------------
-- SLASH verticals
-- ---------------------------------------------------------------------
create table public.verticals (
  slug            text primary key check (slug ~ '^[a-z0-9-]+$'),
  names           jsonb not null,
  description     jsonb not null default '{}'::jsonb,
  article_types   text[] not null default '{}',
  tags            text[] not null default '{}',
  category_slugs  text[] not null default '{}',
  sort_order      int not null default 100,
  is_active       boolean not null default true
);
insert into public.verticals(slug, names, description, article_types, tags, category_slugs, sort_order) values
  ('news',      '{"en":"SLASH News","hi":"स्लैश न्यूज़"}',       '{"en":"Every story from the newsroom","hi":"न्यूज़रूम की हर ख़बर"}', '{news,breaking}', '{}', '{}', 1),
  ('ground',    '{"en":"SLASH Ground","hi":"स्लैश ग्राउंड"}',     '{"en":"Reporting from the ground","hi":"ज़मीनी रिपोर्टिंग"}', '{ground_report}', '{}', '{}', 2),
  ('live',      '{"en":"SLASH Live","hi":"स्लैश लाइव"}',         '{"en":"Live news and updates","hi":"लाइव ख़बरें और अपडेट"}', '{live,breaking}', '{}', '{}', 3),
  ('originals', '{"en":"SLASH Originals","hi":"स्लैश ओरिजिनल्स"}', '{"en":"Documentaries and long-form","hi":"डॉक्यूमेंट्री और विशेष रिपोर्ट"}', '{documentary,long_form}', '{}', '{}', 4),
  ('talks',     '{"en":"SLASH Talks","hi":"स्लैश टॉक्स"}',       '{"en":"Interviews and podcasts","hi":"इंटरव्यू और पॉडकास्ट"}', '{interview,podcast}', '{}', '{}', 5),
  ('shorts',    '{"en":"SLASH Shorts","hi":"स्लैश शॉर्ट्स"}',     '{"en":"Short vertical videos","hi":"छोटे वीडियो"}', '{video}', '{shorts}', '{}', 6),
  ('explains',  '{"en":"SLASH Explains","hi":"स्लैश समझाए"}',    '{"en":"Explainers on the issues that matter","hi":"ज़रूरी मुद्दों को समझिए"}', '{explainer}', '{}', '{}', 7),
  ('culture',   '{"en":"SLASH Culture","hi":"स्लैश कल्चर"}',     '{"en":"Language, culture and heritage","hi":"भाषा, संस्कृति और विरासत"}', '{}', '{}', '{culture,tourism}', 8),
  ('local',     '{"en":"SLASH Local","hi":"स्लैश लोकल"}',        '{"en":"Hyperlocal news by district","hi":"ज़िले-ज़िले की ख़बर"}', '{}', '{}', '{bihar,jharkhand,uttar-pradesh,rural-development}', 9),
  ('factcheck', '{"en":"SLASH FactCheck","hi":"स्लैश फ़ैक्टचेक"}', '{"en":"Verification and fact-checks","hi":"सच की पड़ताल"}', '{fact_check}', '{}', '{fact-check}', 10),
  ('business',  '{"en":"SLASH Business","hi":"स्लैश बिज़नेस"}',   '{"en":"Business and the economy","hi":"कारोबार और अर्थव्यवस्था"}', '{}', '{}', '{business,economy}', 11),
  ('careers',   '{"en":"SLASH Careers","hi":"स्लैश करियर"}',     '{"en":"Jobs, education and opportunities","hi":"नौकरी, शिक्षा और अवसर"}', '{}', '{}', '{employment,education,government-schemes}', 12);

-- ---------------------------------------------------------------------
-- Redirects (old article URLs keep working after a slug change)
-- ---------------------------------------------------------------------
create table public.redirects (
  id          uuid primary key default gen_random_uuid(),
  from_path   text not null unique check (from_path like '/%'),
  to_path     text not null check (to_path like '/%' and to_path <> from_path),
  status_code int not null default 301 check (status_code in (301, 302, 307, 308)),
  hits        int not null default 0,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create or replace function public.articles_slug_redirect()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_old text; v_new text;
begin
  if old.first_published_at is not null and (new.slug <> old.slug or new.language_code <> old.language_code) then
    v_old := '/' || old.language_code || '/news/' || old.slug;
    v_new := '/' || new.language_code || '/news/' || new.slug;
    delete from public.redirects where from_path = v_new;               -- the new URL is a real page again
    update public.redirects set to_path = v_new where to_path = v_old;   -- collapse chains
    insert into public.redirects(from_path, to_path, created_by) values (v_old, v_new, auth.uid())
      on conflict (from_path) do update set to_path = excluded.to_path;
  end if;
  return new;
end $$;
create trigger articles_slug_redirect after update of slug, language_code on public.articles
  for each row execute function public.articles_slug_redirect();
revoke execute on function public.articles_slug_redirect() from public, anon, authenticated;

create or replace function public.resolve_redirect(p_path text)
returns table (to_path text, status_code int) language plpgsql security definer set search_path = '' as $$
begin
  return query update public.redirects r set hits = r.hits + 1 where r.from_path = p_path returning r.to_path, r.status_code;
end $$;

-- ---------------------------------------------------------------------
-- Newsletter subscribers (consent recorded; double opt-in when email is configured)
-- ---------------------------------------------------------------------
create table public.newsletter_subscribers (
  id             uuid primary key default gen_random_uuid(),
  email          text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  language_code  text references public.languages(code),
  district_id    uuid references public.geographic_locations(id),
  status         text not null default 'pending' check (status in ('pending','confirmed','unsubscribed')),
  consent_text   text not null,
  consent_at     timestamptz not null default now(),
  token          uuid not null default gen_random_uuid() unique,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create or replace function public.subscribe_newsletter(p_email text, p_language text default null, p_district uuid default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(trim(p_email));
begin
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then raise exception 'Please enter a valid email address'; end if;
  insert into public.newsletter_subscribers(email, language_code, district_id, consent_text)
  values (v_email, p_language, p_district, 'Subscribed on slash website to receive SLASH newsletters; can unsubscribe any time')
  on conflict (email) do update set
    status = case when public.newsletter_subscribers.status = 'unsubscribed' then 'pending' else public.newsletter_subscribers.status end,
    language_code = coalesce(excluded.language_code, public.newsletter_subscribers.language_code),
    consent_at = now(), updated_at = now();
  return 'ok';
end $$;

create or replace function public.unsubscribe_newsletter(p_token uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.newsletter_subscribers set status = 'unsubscribed', updated_at = now() where token = p_token;
  return found;
end $$;

-- ---------------------------------------------------------------------
-- Author pages
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists public_slug text unique;

create or replace function public.profiles_slug()
returns trigger language plpgsql set search_path = '' as $$
declare v_base text;
begin
  if new.public_slug is null or new.public_slug = '' then
    v_base := trim(both '-' from lower(regexp_replace(coalesce(new.display_name, new.full_name, split_part(new.email, '@', 1), 'reporter'), '[^a-zA-Z0-9]+', '-', 'g')));
    if v_base = '' then v_base := 'reporter'; end if;
    new.public_slug := left(v_base, 40) || '-' || left(replace(new.id::text, '-', ''), 6);
  end if;
  return new;
end $$;
create trigger profiles_slug before insert or update on public.profiles
  for each row execute function public.profiles_slug();
revoke execute on function public.profiles_slug() from public, anon, authenticated;
update public.profiles set public_slug = null where public_slug is null;  -- fills existing rows

-- Public author card (newsroom members only; no email/phone)
create or replace function public.author_card(p_id uuid default null, p_slug text default null)
returns table (id uuid, slug text, name text, bio text, avatar_url text, role_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.public_slug, coalesce(p.display_name, p.full_name, 'SLASH'), p.bio, p.avatar_url, r.name
    from public.profiles p join public.roles r on r.code = p.role
   where (p.id = p_id or p.public_slug = p_slug) and p.is_active and p.role <> 'reader'
   limit 1
$$;

-- ---------------------------------------------------------------------
-- Location hierarchy, trending topics, filtered search
-- ---------------------------------------------------------------------
create or replace function public.location_descendants(p_id uuid)
returns setof uuid language sql stable set search_path = '' as $$
  with recursive t as (
    select id from public.geographic_locations where id = p_id
    union all
    select g.id from public.geographic_locations g join t on g.parent_id = t.id
  ) select id from t
$$;

create or replace function public.articles_in_location(p_location uuid, p_language text, p_limit int default 36)
returns setof public.live_articles language sql stable security invoker set search_path = '' as $$
  select * from public.live_articles
   where language_code = p_language and location_id in (select public.location_descendants(p_location))
   order by published_at desc limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.trending_topics(p_language text, p_limit int default 10)
returns table (tag text, score bigint) language sql stable security invoker set search_path = '' as $$
  select t.tag, sum(a.view_count + 1)::bigint as score
    from public.live_articles a, unnest(a.tags) as t(tag)
   where a.language_code = p_language and a.published_at > now() - interval '3 days'
   group by t.tag order by score desc, t.tag limit least(greatest(p_limit, 1), 30)
$$;

create or replace function public.search_articles_filtered(
  p_query text, p_language text default null, p_category uuid default null, p_location uuid default null,
  p_from date default null, p_to date default null, p_limit int default 40)
returns table (id uuid, language_code text, slug text, headline text, summary text,
               cover_image_url text, published_at timestamptz, rank real)
language sql stable security invoker set search_path = '' as $$
  with q as (select normalize(trim(coalesce(p_query, '')), NFC) as text)
  select a.id, a.language_code, a.slug, a.headline, a.summary, a.cover_image_url, a.published_at,
         (case when length(q.text) >= 2 then ts_rank(a.search, websearch_to_tsquery('simple', q.text)) + extensions.similarity(a.headline, q.text) else 0 end)::real as rank
    from public.articles a, q
   where public.article_is_live(a.status, a.scheduled_for)
     and (p_language is null or a.language_code = p_language)
     and (p_category is null or a.category_id = p_category)
     and (p_location is null or a.location_id in (select public.location_descendants(p_location)))
     and (p_from is null or a.published_at >= p_from)
     and (p_to is null or a.published_at < p_to + 1)
     and (length(q.text) < 2 and (p_category is not null or p_location is not null or p_from is not null)
          or a.search @@ websearch_to_tsquery('simple', q.text)
          or extensions.similarity(a.headline, q.text) > 0.2
          or a.headline ilike '%' || q.text || '%')
   order by rank desc, a.published_at desc
   limit least(greatest(coalesce(p_limit, 40), 1), 100)
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.homepage_sections enable row level security;
alter table public.verticals enable row level security;
alter table public.redirects enable row level security;
alter table public.newsletter_subscribers enable row level security;

create policy "sections public read" on public.homepage_sections for select using (is_active or (select public.has_permission('homepage.manage')));
create policy "sections manage" on public.homepage_sections for all to authenticated
  using ((select public.has_permission('homepage.manage'))) with check ((select public.has_permission('homepage.manage')));
create policy "verticals public read" on public.verticals for select using (is_active or (select public.has_permission('settings.manage')));
create policy "verticals manage" on public.verticals for all to authenticated
  using ((select public.has_permission('settings.manage'))) with check ((select public.has_permission('settings.manage')));
create policy "redirects manage" on public.redirects for all to authenticated
  using ((select public.has_permission('settings.manage'))) with check ((select public.has_permission('settings.manage')));
create policy "subscribers read" on public.newsletter_subscribers for select to authenticated
  using ((select public.has_permission('subscribers.view')));

revoke insert, update, delete on public.homepage_sections, public.verticals, public.redirects, public.newsletter_subscribers from anon;
revoke all on public.newsletter_subscribers, public.redirects from anon;
grant execute on function public.subscribe_newsletter(text, text, uuid) to anon, authenticated;
grant execute on function public.unsubscribe_newsletter(uuid) to anon, authenticated;
grant execute on function public.resolve_redirect(text) to anon, authenticated;
