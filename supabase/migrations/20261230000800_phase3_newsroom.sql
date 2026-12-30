-- =====================================================================
-- SLASH Phase 3: editorial CMS
-- assignments & deadlines, internal comments, source management,
-- in-app notifications (incl. breaking-news escalation), media library,
-- polls, priority / embargo / retraction, duplicate detection.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Article fields
-- ---------------------------------------------------------------------
alter table public.articles
  add column if not exists priority text not null default 'normal' check (priority in ('normal','high','urgent')),
  add column if not exists embargo_until timestamptz,
  add column if not exists is_retracted boolean not null default false,
  add column if not exists retraction_note text check (length(retraction_note) <= 2000);

-- Embargo and retraction rules (runs before articles_guard: alphabetical order)
create or replace function public.articles_embargo_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.embargo_until is not null and new.embargo_until > now() then
    if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
      raise exception 'Embargoed until % — schedule it instead of publishing now', to_char(new.embargo_until at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI "IST"');
    end if;
    if new.status = 'scheduled' and new.scheduled_for < new.embargo_until then
      raise exception 'Scheduled time is before the embargo ends';
    end if;
  end if;
  if public.is_client_request() and (new.is_retracted, new.retraction_note) is distinct from
     (case when tg_op = 'UPDATE' then old.is_retracted else false end, case when tg_op = 'UPDATE' then old.retraction_note else null end) then
    if not public.can_publish() then raise exception 'Only editors with publishing rights can retract a story'; end if;
    if new.is_retracted and coalesce(trim(new.retraction_note), '') = '' then raise exception 'A retraction needs a public note'; end if;
  end if;
  return new;
end $$;
create trigger articles_embargo_guard before insert or update on public.articles
  for each row execute function public.articles_embargo_guard();
revoke execute on function public.articles_embargo_guard() from public, anon, authenticated;

create or replace view public.live_articles with (security_invoker = true) as
  select a.id, a.translation_group, a.language_code, a.slug, a.headline, a.subheadline, a.summary,
         a.body, a.byline, a.cover_image_url, a.cover_caption, a.cover_credit, a.article_type,
         a.category_id, a.location_id, a.is_breaking, a.is_featured, a.is_sponsored,
         a.source_attribution, a.tags, a.seo_title, a.seo_description, a.published_at,
         a.first_published_at, a.updated_at, a.corrections,
         coalesce(s.view_count, 0) as view_count,
         a.is_editors_pick, a.video_url, a.gallery, a.fact_check, a.author_id,
         a.is_retracted, a.retraction_note
    from public.articles a
    left join public.article_stats s on s.article_id = a.id
   where public.article_is_live(a.status, a.scheduled_for);

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text,
  link        text,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, is_read, created_at desc);

create or replace function public.notify(p_user uuid, p_type text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications(user_id, type, title, body, link)
  select p_user, p_type, left(p_title, 200), left(p_body, 500), p_link
  where p_user is not null and p_user is distinct from auth.uid()
$$;
revoke execute on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;

-- Story moved → tell the author; urgent/breaking submitted → tell publishers of that language
create or replace function public.articles_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.status is distinct from old.status then
    perform public.notify(new.author_id, 'article.status', 'Your story is now: ' || replace(new.status, '_', ' '),
      new.headline || coalesce(' — ' || nullif(current_setting('slash.review_note', true), ''), ''), '/newsroom/articles/' || new.id);
    if new.status = 'submitted' and (new.is_breaking or new.priority = 'urgent') then
      for r in select distinct p.id from public.profiles p
               join public.role_permissions rp on rp.role_code = p.role and rp.permission_code = 'articles.publish'
               where p.is_active and (cardinality(p.languages) = 0 or new.language_code = any(p.languages)) loop
        perform public.notify(r.id, 'article.urgent', '⚡ Urgent story waiting for review', new.headline, '/newsroom/articles/' || new.id);
      end loop;
    end if;
  end if;
  return new;
end $$;
create trigger articles_notify after update on public.articles
  for each row execute function public.articles_notify();
revoke execute on function public.articles_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Assignments
-- ---------------------------------------------------------------------
create table public.editorial_assignments (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (length(title) between 3 and 200),
  brief          text check (length(brief) <= 4000),
  language_code  text references public.languages(code),
  category_id    uuid references public.categories(id) on delete set null,
  location_id    uuid references public.geographic_locations(id) on delete set null,
  assigned_to    uuid references public.profiles(id) on delete set null,
  assigned_by    uuid default auth.uid() references public.profiles(id) on delete set null,
  deadline       timestamptz,
  priority       text not null default 'normal' check (priority in ('normal','high','urgent')),
  status         text not null default 'open' check (status in ('open','accepted','in_progress','filed','done','cancelled')),
  article_id     uuid references public.articles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index assignments_assignee_idx on public.editorial_assignments(assigned_to, status, deadline);
create index assignments_deadline_idx on public.editorial_assignments(deadline);

-- Assignees may only move status and link their story
create or replace function public.assignments_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if public.is_client_request() and not public.has_permission('articles.review') then
    if tg_op = 'INSERT' then raise exception 'Only editors can create assignments'; end if;
    if (new.title, new.brief, new.language_code, new.category_id, new.location_id, new.assigned_to, new.assigned_by, new.deadline, new.priority)
       is distinct from (old.title, old.brief, old.language_code, old.category_id, old.location_id, old.assigned_to, old.assigned_by, old.deadline, old.priority) then
      raise exception 'Only editors can change the assignment details';
    end if;
    if new.status in ('done') then raise exception 'An editor marks assignments as done'; end if;
  end if;
  return new;
end $$;
create trigger assignments_guard before insert or update on public.editorial_assignments
  for each row execute function public.assignments_guard();
revoke execute on function public.assignments_guard() from public, anon, authenticated;

create or replace function public.assignments_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) then
    perform public.notify(new.assigned_to, 'assignment.new', 'New assignment: ' || new.title,
      coalesce('Deadline ' || to_char(new.deadline at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'), 'No deadline'), '/newsroom/assignments');
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    perform public.notify(new.assigned_by, 'assignment.status', 'Assignment ' || replace(new.status, '_', ' ') || ': ' || new.title, null, '/newsroom/assignments');
  end if;
  return new;
end $$;
create trigger assignments_notify after insert or update on public.editorial_assignments
  for each row execute function public.assignments_notify();
revoke execute on function public.assignments_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Internal comments and sources
-- ---------------------------------------------------------------------
create table public.editorial_comments (
  id          uuid primary key default gen_random_uuid(),
  article_id  uuid not null references public.articles(id) on delete cascade,
  author_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body        text not null check (length(body) between 1 and 4000),
  is_resolved boolean not null default false,
  created_at  timestamptz not null default now()
);
create index editorial_comments_article_idx on public.editorial_comments(article_id, created_at);

create or replace function public.comments_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_author uuid; v_headline text;
begin
  select a.author_id, a.headline into v_author, v_headline from public.articles a where a.id = new.article_id;
  perform public.notify(v_author, 'comment.new', 'New newsroom comment', left(new.body, 140) || ' — ' || v_headline, '/newsroom/articles/' || new.article_id || '#comments');
  return new;
end $$;
create trigger comments_notify after insert on public.editorial_comments
  for each row execute function public.comments_notify();
revoke execute on function public.comments_notify() from public, anon, authenticated;

create table public.article_sources (
  id              uuid primary key default gen_random_uuid(),
  article_id      uuid not null references public.articles(id) on delete cascade,
  name            text not null check (length(name) between 1 and 200),
  source_type     text not null default 'person' check (source_type in ('person','official','document','organisation','media','social','other')),
  description     text check (length(description) <= 1000),
  url             text check (url is null or url ~ '^https?://'),
  contact         text check (length(contact) <= 200),
  is_confidential boolean not null default false,
  created_by      uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index article_sources_article_idx on public.article_sources(article_id);

-- ---------------------------------------------------------------------
-- Media library
-- ---------------------------------------------------------------------
create table public.media_assets (
  id            uuid primary key default gen_random_uuid(),
  storage_path  text unique,
  url           text not null check (url ~ '^https://'),
  kind          text not null default 'image' check (kind in ('image','video','audio','document')),
  mime          text,
  size_bytes    bigint check (size_bytes >= 0),
  width         int,
  height        int,
  sha256        text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  title         text check (length(title) <= 200),
  alt           text check (length(alt) <= 500),
  caption       text check (length(caption) <= 1000),
  credit        text check (length(credit) <= 200),
  license       text not null default 'staff' check (license in ('staff','agency','contributor','creative_commons','licensed','handout','unknown')),
  rights_notes  text check (length(rights_notes) <= 1000),
  tags          text[] not null default '{}',
  uploaded_by   uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index media_assets_sha_idx on public.media_assets(sha256);
create index media_assets_created_idx on public.media_assets(created_at desc);
create index media_assets_search_idx on public.media_assets using gin (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(caption,'') || ' ' || coalesce(credit,'')));

-- ---------------------------------------------------------------------
-- Polls (story block)
-- ---------------------------------------------------------------------
create table public.polls (
  id          uuid primary key default gen_random_uuid(),
  question    text not null check (length(question) between 3 and 300),
  options     text[] not null check (cardinality(options) between 2 and 6),
  is_open     boolean not null default true,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create table public.poll_votes (
  poll_id     uuid not null references public.polls(id) on delete cascade,
  voter_key   text not null check (length(voter_key) between 16 and 64),
  option_index int not null check (option_index >= 0),
  created_at  timestamptz not null default now(),
  primary key (poll_id, voter_key)
);

create or replace function public.vote_poll(p_poll uuid, p_option int, p_voter text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_poll public.polls;
begin
  select * into v_poll from public.polls where id = p_poll;
  if v_poll.id is null or not v_poll.is_open then raise exception 'This poll is closed'; end if;
  if p_option < 0 or p_option >= cardinality(v_poll.options) then raise exception 'Invalid option'; end if;
  insert into public.poll_votes(poll_id, voter_key, option_index) values (p_poll, p_voter, p_option)
    on conflict (poll_id, voter_key) do nothing;
end $$;

create or replace function public.poll_results(p_poll uuid)
returns table (question text, options text[], counts int[], is_open boolean)
language sql stable security definer set search_path = '' as $$
  select p.question, p.options,
         array(select coalesce((select count(*)::int from public.poll_votes v where v.poll_id = p.id and v.option_index = i - 1), 0)
               from generate_series(1, cardinality(p.options)) as i),
         p.is_open
    from public.polls p where p.id = p_poll
$$;

-- ---------------------------------------------------------------------
-- Duplicate detection (visible stories with similar headlines)
-- ---------------------------------------------------------------------
create or replace function public.similar_articles(p_headline text, p_exclude uuid default null, p_limit int default 5)
returns table (id uuid, headline text, language_code text, status text, updated_at timestamptz, score real)
language sql stable security invoker set search_path = '' as $$
  select a.id, a.headline, a.language_code, a.status, a.updated_at, extensions.similarity(a.headline, p_headline) as score
    from public.articles a
   where length(trim(p_headline)) >= 8 and (p_exclude is null or a.id <> p_exclude)
     and a.created_at > now() - interval '30 days'
     and extensions.similarity(a.headline, p_headline) > 0.35
   order by score desc limit least(greatest(p_limit, 1), 10)
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.notifications enable row level security;
alter table public.editorial_assignments enable row level security;
alter table public.editorial_comments enable row level security;
alter table public.article_sources enable row level security;
alter table public.media_assets enable row level security;
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;

create policy "own notifications read"   on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "own notifications update" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own notifications delete" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

create policy "assignments read" on public.editorial_assignments for select to authenticated
  using (assigned_to = (select auth.uid()) or assigned_by = (select auth.uid()) or (select public.has_permission('articles.review')));
create policy "assignments create" on public.editorial_assignments for insert to authenticated
  with check ((select public.has_permission('articles.review')));
create policy "assignments update" on public.editorial_assignments for update to authenticated
  using (assigned_to = (select auth.uid()) or (select public.has_permission('articles.review')))
  with check (assigned_to = (select auth.uid()) or (select public.has_permission('articles.review')));
create policy "assignments delete" on public.editorial_assignments for delete to authenticated
  using ((select public.has_permission('articles.review')));

-- Comments and sources follow article visibility (non-live drafts are only visible to the author and editors)
create policy "comments read" on public.editorial_comments for select to authenticated
  using ((select public.is_newsroom()) and exists (select 1 from public.articles a where a.id = article_id
         and (a.author_id = (select auth.uid()) or public.has_permission('articles.view_all'))));
create policy "comments write" on public.editorial_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and (select public.is_newsroom())
              and exists (select 1 from public.articles a where a.id = article_id
                          and (a.author_id = (select auth.uid()) or public.has_permission('articles.view_all'))));
create policy "comments resolve" on public.editorial_comments for update to authenticated
  using (author_id = (select auth.uid()) or (select public.has_permission('articles.review')))
  with check (author_id = (select auth.uid()) or (select public.has_permission('articles.review')));
create policy "comments delete" on public.editorial_comments for delete to authenticated using (author_id = (select auth.uid()));

create policy "sources read" on public.article_sources for select to authenticated
  using (exists (select 1 from public.articles a where a.id = article_id
         and (a.author_id = (select auth.uid())
              or (public.has_permission('articles.view_all') and (not is_confidential or public.has_permission('articles.review'))))));
create policy "sources write" on public.article_sources for insert to authenticated
  with check (exists (select 1 from public.articles a where a.id = article_id
              and (a.author_id = (select auth.uid()) or public.has_permission('articles.edit_any'))));
create policy "sources delete" on public.article_sources for delete to authenticated
  using (created_by = (select auth.uid()) or (select public.has_permission('articles.edit_any')));

create policy "media read"   on public.media_assets for select to authenticated using ((select public.is_newsroom()));
create policy "media insert" on public.media_assets for insert to authenticated
  with check ((select public.has_permission('media.upload')) and uploaded_by = (select auth.uid()));
create policy "media update" on public.media_assets for update to authenticated
  using (uploaded_by = (select auth.uid()) or (select public.has_permission('articles.edit_any')))
  with check (uploaded_by = (select auth.uid()) or (select public.has_permission('articles.edit_any')));
create policy "media delete" on public.media_assets for delete to authenticated
  using (uploaded_by = (select auth.uid()) or (select public.has_permission('settings.manage')));

create policy "polls public read" on public.polls for select using (true);
create policy "polls create" on public.polls for insert to authenticated with check ((select public.has_permission('articles.create')));
create policy "polls close"  on public.polls for update to authenticated
  using (created_by = (select auth.uid()) or (select public.has_permission('articles.edit_any')))
  with check (created_by = (select auth.uid()) or (select public.has_permission('articles.edit_any')));

revoke insert, update, delete on public.notifications, public.editorial_assignments, public.editorial_comments,
  public.article_sources, public.media_assets, public.polls from anon;
revoke all on public.poll_votes, public.notifications, public.editorial_assignments, public.editorial_comments, public.article_sources, public.media_assets from anon;
grant execute on function public.vote_poll(uuid, int, text) to anon, authenticated;
grant execute on function public.poll_results(uuid) to anon, authenticated;
