-- =====================================================================
-- SLASH Phase 6 (part): AI agents
-- Four agents (Newsroom, Language & Media, Editor, Growth) run on the
-- server with the signed-in user's own session, so every article they
-- read or write is still checked by Row Level Security.
-- * permissions ai.use / ai.manage in the editable matrix
-- * ai_runs: one row per agent task (who, what, model, tokens, output)
-- * ai_quota(): per-user hourly and daily limits, editable in site_settings
-- AI output is always a suggestion: nothing is published by an agent.
-- =====================================================================

insert into public.permissions(code, module, name, description, sort_order) values
  ('ai.use',    'AI agents', 'Use AI agents',        'Run the Newsroom, Language & Media, Editor and Growth agents', 95),
  ('ai.manage', 'AI agents', 'Manage AI agents',     'See every AI run, usage and limits',                           96)
on conflict (code) do nothing;

insert into public.role_permissions(role_code, permission_code, granted_by)
select r, 'ai.use', null from unnest(array[
  'super_admin','editor_in_chief','managing_editor','news_editor','language_editor','state_bureau_chief',
  'district_bureau_chief','reporter','stringer','photojournalist','video_journalist','translator',
  'fact_checker','seo_editor','social_media_manager','sales_manager','advertisement_manager'
]) as r
on conflict do nothing;

insert into public.role_permissions(role_code, permission_code, granted_by)
select r, 'ai.manage', null from unnest(array['super_admin','editor_in_chief','managing_editor']) as r
on conflict do nothing;

-- Default limits (Super Admin can change the JSON in site_settings)
insert into public.site_settings(key, value) values
  ('ai_limits', '{"per_hour": 40, "per_day": 200}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Run log
-- ---------------------------------------------------------------------
create table public.ai_runs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  agent          text not null check (agent in ('newsroom','language_media','editor','growth')),
  task           text not null check (task ~ '^[a-z_]+$' and length(task) <= 40),
  article_id     uuid references public.articles(id) on delete set null,
  language_code  text references public.languages(code),
  model          text check (length(model) <= 120),
  input_preview  text check (length(input_preview) <= 500),
  input          jsonb not null default '{}'::jsonb check (octet_length(input::text) <= 40000),
  output         jsonb,
  status         text not null default 'ok' check (status in ('ok','error')),
  error          text check (length(error) <= 1000),
  input_tokens   int not null default 0 check (input_tokens >= 0),
  output_tokens  int not null default 0 check (output_tokens >= 0),
  duration_ms    int not null default 0 check (duration_ms >= 0),
  applied_at     timestamptz,
  created_at     timestamptz not null default now()
);
create index ai_runs_user_idx    on public.ai_runs(user_id, created_at desc);
create index ai_runs_article_idx on public.ai_runs(article_id, created_at desc);
create index ai_runs_created_idx on public.ai_runs(created_at desc);

alter table public.ai_runs enable row level security;

create policy "ai runs own insert" on public.ai_runs for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_permission('ai.use')));
create policy "ai runs read" on public.ai_runs for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('ai.manage')));
-- The only thing a user may change later is marking their own run as applied
create policy "ai runs own update" on public.ai_runs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.ai_runs_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_request() and (to_jsonb(new) - 'applied_at') is distinct from (to_jsonb(old) - 'applied_at') then
    raise exception 'AI runs are read-only; only the applied time can be set';
  end if;
  return new;
end $$;
create trigger ai_runs_guard before update on public.ai_runs
  for each row execute function public.ai_runs_guard();
revoke execute on function public.ai_runs_guard() from public, anon, authenticated;

revoke all on public.ai_runs from anon;
grant select, insert, update on public.ai_runs to authenticated;

-- ---------------------------------------------------------------------
-- Quota: how many runs the signed-in user has left this hour / today
-- ---------------------------------------------------------------------
create or replace function public.ai_quota()
returns table(allowed boolean, used_hour int, used_day int, per_hour int, per_day int)
language sql stable security definer set search_path = '' as $$
  with lim as (
    select coalesce((select (value->>'per_hour')::int from public.site_settings where key = 'ai_limits'), 40) as h,
           coalesce((select (value->>'per_day')::int  from public.site_settings where key = 'ai_limits'), 200) as d
  ), used as (
    select count(*) filter (where created_at > now() - interval '1 hour')::int as uh,
           count(*) filter (where created_at > now() - interval '1 day')::int  as ud
      from public.ai_runs where user_id = auth.uid()
  )
  select public.has_permission('ai.use') and u.uh < l.h and u.ud < l.d, u.uh, u.ud, l.h, l.d
    from used u, lim l
$$;
revoke execute on function public.ai_quota() from public, anon;
grant execute on function public.ai_quota() to authenticated;
