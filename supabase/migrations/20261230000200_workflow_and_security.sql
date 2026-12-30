-- =====================================================================
-- SLASH — editorial workflow enforcement, triggers, RPCs and RLS
-- =====================================================================

-- ---------------------------------------------------------------------
-- New auth user -> profile (role 'reader'; promotion is done by an admin)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, display_name)
  values (new.id, new.email,
          nullif(new.raw_user_meta_data->>'full_name', ''),
          nullif(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Profiles: block privilege escalation from client requests
-- ---------------------------------------------------------------------
create or replace function public.profiles_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if public.is_client_request() then
    if new.id <> old.id or new.email is distinct from old.email then
      raise exception 'id and email cannot be changed here';
    end if;
    if (new.role, new.is_active, new.languages, new.district_ids, new.reporter_code)
       is distinct from (old.role, old.is_active, old.languages, old.district_ids, old.reporter_code) then
      if not public.is_admin() then
        raise exception 'Only an administrator can change roles, access or coverage';
      end if;
      if (new.role = 'super_admin' or old.role = 'super_admin') and public.app_role() <> 'super_admin' then
        raise exception 'Only a Super Admin can grant or remove Super Admin';
      end if;
      if old.id = auth.uid() and new.role <> old.role then
        raise exception 'You cannot change your own role';
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

create or replace function public.profiles_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.role, new.is_active) is distinct from (old.role, old.is_active) then
    perform public.write_audit('profile.access_changed', 'profile', new.id::text,
      jsonb_build_object('from_role', old.role, 'to_role', new.role,
                         'from_active', old.is_active, 'to_active', new.is_active));
  end if;
  return new;
end $$;

create trigger profiles_audit after update on public.profiles
  for each row execute function public.profiles_audit();

-- ---------------------------------------------------------------------
-- Articles: workflow state machine (runs as the caller, so it sees the caller's role)
-- ---------------------------------------------------------------------
create or replace function public.articles_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_publisher boolean := public.can_publish();
  v_editor    boolean := public.is_editor();
  v_name      text;
begin
  new.updated_at := now();
  new.slug := lower(new.slug);
  if new.article_type = 'sponsored' then new.is_sponsored := true; end if;

  if tg_op = 'INSERT' then
    if public.is_client_request() then
      if not public.is_newsroom() then
        raise exception 'Only newsroom members can create articles';
      end if;
      if not v_publisher then
        new.author_id := auth.uid();
        new.is_featured := false;
        if new.status not in ('draft','submitted') then
          raise exception 'New articles must start as draft or submitted';
        end if;
      end if;
    end if;
    if new.byline is null then
      select coalesce(p.display_name, p.full_name) into v_name from public.profiles p where p.id = new.author_id;
      new.byline := v_name;
    end if;
  else
    -- UPDATE
    if new.id <> old.id or new.created_at <> old.created_at
       or new.first_published_at is distinct from old.first_published_at and public.is_client_request() then
      raise exception 'Protected fields cannot be changed';
    end if;

    if public.is_client_request() and not v_publisher and old.status in ('published','scheduled') then
      raise exception 'Only an editor with publishing rights can change a live or scheduled story';
    end if;

    if public.is_client_request() and not v_publisher then
      new.author_id := old.author_id;
      new.is_featured := old.is_featured;
      new.published_at := old.published_at;
    end if;

    if new.status is distinct from old.status and public.is_client_request() then
      if v_publisher then
        null; -- publishers may move an article to any state (rules below still apply)
      elsif v_editor then
        if new.status in ('published','scheduled','unpublished') then
          raise exception 'Your role can review and approve, but not publish';
        end if;
      else
        if not (
             (old.status = 'draft'             and new.status = 'submitted') or
             (old.status = 'submitted'         and new.status = 'draft') or
             (old.status = 'changes_requested' and new.status in ('submitted','draft'))
           ) then
          raise exception 'Reporters can only submit or withdraw their own drafts (% -> %)', old.status, new.status;
        end if;
      end if;
    end if;
  end if;

  -- Publication rules (both INSERT and UPDATE)
  if new.status = 'scheduled' then
    if new.scheduled_for is null
       or ((tg_op = 'INSERT' or old.status <> 'scheduled' or new.scheduled_for is distinct from old.scheduled_for)
           and new.scheduled_for <= now()) then
      raise exception 'A scheduled article needs a future publish time';
    end if;
    new.published_at := new.scheduled_for;
  elsif new.status = 'published' then
    if tg_op = 'INSERT' or old.status is distinct from 'published' then
      new.published_at := coalesce(case when tg_op = 'UPDATE' and old.status = 'scheduled' then old.scheduled_for end, now());
    end if;
    new.scheduled_for := null;
  end if;
  if new.status in ('published','scheduled') and new.first_published_at is null then
    new.first_published_at := new.published_at;
  end if;
  if new.status in ('published','scheduled') and length(trim(new.body)) < 1 then
    raise exception 'Cannot publish an article with an empty body';
  end if;
  return new;
end $$;

create trigger articles_guard before insert or update on public.articles
  for each row execute function public.articles_guard();

-- Version snapshot + review log + audit (definer: writes to protected tables)
create or replace function public.articles_history()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_next int;
begin
  if tg_op = 'INSERT' then
    insert into public.article_stats(article_id) values (new.id) on conflict do nothing;
    perform public.write_audit('article.created', 'article', new.id::text,
      jsonb_build_object('status', new.status, 'language', new.language_code));
    return new;
  end if;

  if (new.headline, new.subheadline, new.summary, new.body)
     is distinct from (old.headline, old.subheadline, old.summary, old.body) then
    select coalesce(max(version_number), 0) + 1 into v_next
      from public.article_versions where article_id = old.id;
    insert into public.article_versions(article_id, version_number, headline, subheadline, summary, body, status, edited_by)
    values (old.id, v_next, old.headline, old.subheadline, old.summary, old.body, old.status, auth.uid());
  end if;

  if new.status is distinct from old.status then
    insert into public.editorial_reviews(article_id, reviewer_id, from_status, to_status, note)
    values (new.id, auth.uid(), old.status, new.status,
            nullif(current_setting('slash.review_note', true), ''));
    perform public.write_audit('article.status_changed', 'article', new.id::text,
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return new;
end $$;

create trigger articles_history after insert or update on public.articles
  for each row execute function public.articles_history();

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------

-- Change status with an optional editorial note. SECURITY INVOKER: RLS + guard apply.
create or replace function public.change_article_status(
  p_article uuid, p_status text, p_note text default null, p_scheduled_for timestamptz default null)
returns public.articles language plpgsql security invoker set search_path = '' as $$
declare v_row public.articles;
begin
  perform set_config('slash.review_note', coalesce(left(p_note, 4000), ''), true);
  update public.articles
     set status = p_status,
         scheduled_for = case when p_status = 'scheduled' then p_scheduled_for else scheduled_for end
   where id = p_article
  returning * into v_row;
  if v_row.id is null then
    raise exception 'Article not found or you do not have permission to change it';
  end if;
  return v_row;
end $$;

-- Count a page view for a live article.
create or replace function public.record_view(p_article uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.articles a
                 where a.id = p_article and public.article_is_live(a.status, a.scheduled_for)) then
    return;
  end if;
  insert into public.article_stats(article_id, view_count, updated_at) values (p_article, 1, now())
    on conflict (article_id) do update set view_count = public.article_stats.view_count + 1, updated_at = now();
  insert into public.article_views_daily(article_id, day, views)
    values (p_article, (now() at time zone 'Asia/Kolkata')::date, 1)
    on conflict (article_id, day) do update set views = public.article_views_daily.views + 1;
end $$;

-- Public tip submission; returns the reference code only.
create or replace function public.submit_news_tip(
  p_title text, p_details text, p_name text default null, p_contact text default null,
  p_is_confidential boolean default false, p_language text default null,
  p_district uuid default null, p_location text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_ref text;
begin
  insert into public.news_tips(title, details, name, contact, is_confidential, language_code, district_id, location_text)
  values (trim(p_title), trim(p_details), nullif(trim(p_name), ''), nullif(trim(p_contact), ''),
          coalesce(p_is_confidential, false), p_language, p_district, nullif(trim(p_location), ''))
  returning reference_code into v_ref;
  return v_ref;
end $$;

-- Public tip status lookup by reference code (no personal data returned).
create or replace function public.get_tip_status(p_reference text)
returns table (reference_code text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.reference_code, t.status, t.created_at from public.news_tips t
   where t.reference_code = upper(trim(p_reference))
$$;

-- Multilingual full-text + fuzzy headline search over live articles.
create or replace function public.search_articles(p_query text, p_language text default null, p_limit int default 30)
returns table (id uuid, language_code text, slug text, headline text, summary text,
               cover_image_url text, published_at timestamptz, rank real)
language sql stable security invoker set search_path = '' as $$
  with q as (select normalize(trim(coalesce(p_query, '')), NFC) as text)
  select a.id, a.language_code, a.slug, a.headline, a.summary, a.cover_image_url, a.published_at,
         (ts_rank(a.search, websearch_to_tsquery('simple', q.text))
          + extensions.similarity(a.headline, q.text))::real as rank
    from public.articles a, q
   where length(q.text) >= 2
     and public.article_is_live(a.status, a.scheduled_for)
     and (p_language is null or a.language_code = p_language)
     and (a.search @@ websearch_to_tsquery('simple', q.text)
          or extensions.similarity(a.headline, q.text) > 0.2
          or a.headline ilike '%' || q.text || '%')
   order by rank desc, a.published_at desc
   limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

revoke execute on function public.record_view(uuid) from public;
grant execute on function public.record_view(uuid) to anon, authenticated;
revoke execute on function public.submit_news_tip(text,text,text,text,boolean,text,uuid,text) from public;
grant execute on function public.submit_news_tip(text,text,text,text,boolean,text,uuid,text) to anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Public read view of live articles (respects RLS of the caller)
-- ---------------------------------------------------------------------
create view public.live_articles with (security_invoker = true) as
  select a.id, a.translation_group, a.language_code, a.slug, a.headline, a.subheadline, a.summary,
         a.body, a.byline, a.cover_image_url, a.cover_caption, a.cover_credit, a.article_type,
         a.category_id, a.location_id, a.is_breaking, a.is_featured, a.is_sponsored,
         a.source_attribution, a.tags, a.seo_title, a.seo_description, a.published_at,
         a.first_published_at, a.updated_at, a.corrections,
         coalesce(s.view_count, 0) as view_count
    from public.articles a
    left join public.article_stats s on s.article_id = a.id
   where public.article_is_live(a.status, a.scheduled_for);

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.languages            enable row level security;
alter table public.categories           enable row level security;
alter table public.geographic_locations enable row level security;
alter table public.profiles             enable row level security;
alter table public.articles             enable row level security;
alter table public.article_versions     enable row level security;
alter table public.editorial_reviews    enable row level security;
alter table public.article_stats        enable row level security;
alter table public.article_views_daily  enable row level security;
alter table public.news_tips            enable row level security;
alter table public.site_settings        enable row level security;
alter table public.audit_logs           enable row level security;

-- Reference data: public read, admin write
create policy "languages read"   on public.languages for select using (is_active or (select public.is_admin()));
create policy "languages admin"  on public.languages for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "categories read"  on public.categories for select using (is_active or (select public.is_newsroom()));
create policy "categories admin" on public.categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "locations read"   on public.geographic_locations for select using (is_active or (select public.is_newsroom()));
create policy "locations admin"  on public.geographic_locations for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "settings read"    on public.site_settings for select using (true);
create policy "settings admin"   on public.site_settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Profiles: self, editors read all, admins update; nobody inserts/deletes via API
create policy "profiles self read"   on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_editor()));
create policy "profiles self update" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

-- Articles
create policy "articles public read" on public.articles for select
  using (public.article_is_live(status, scheduled_for));
create policy "articles newsroom read" on public.articles for select to authenticated
  using (author_id = (select auth.uid())
         or ((select public.is_editor()) and public.has_language(language_code))
         or (select public.app_role()) in ('fact_checker','seo_editor'));
create policy "articles insert" on public.articles for insert to authenticated
  with check ((select public.is_newsroom()) and public.has_language(language_code)
              and (author_id = (select auth.uid()) or (select public.can_publish())));
create policy "articles author update" on public.articles for update to authenticated
  using (author_id = (select auth.uid()) and status in ('draft','submitted','changes_requested'))
  with check (author_id = (select auth.uid()) and status in ('draft','submitted','changes_requested'));
create policy "articles editor update" on public.articles for update to authenticated
  using ((select public.is_editor()) and public.has_language(language_code))
  with check ((select public.is_editor()) and public.has_language(language_code));
create policy "articles admin delete" on public.articles for delete to authenticated
  using ((select public.is_admin()) or (author_id = (select auth.uid()) and status = 'draft'));

-- Versions & reviews: visible to whoever can see the article
create policy "versions read" on public.article_versions for select to authenticated
  using (exists (select 1 from public.articles a where a.id = article_id));
create policy "reviews read" on public.editorial_reviews for select to authenticated
  using (exists (select 1 from public.articles a where a.id = article_id));

-- Stats: totals public, daily breakdown newsroom only; writes only via record_view()
create policy "stats read" on public.article_stats for select using (true);
create policy "daily views read" on public.article_views_daily for select to authenticated
  using ((select public.is_newsroom()));

-- Tips: no direct public insert (use submit_news_tip); editors manage
create policy "tips editors read"   on public.news_tips for select to authenticated using ((select public.is_editor()));
create policy "tips editors update" on public.news_tips for update to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));

-- Audit: admins read only
create policy "audit admin read" on public.audit_logs for select to authenticated using ((select public.is_admin()));

-- Belt and braces: anon never writes tables directly
revoke insert, update, delete on all tables in schema public from anon;
