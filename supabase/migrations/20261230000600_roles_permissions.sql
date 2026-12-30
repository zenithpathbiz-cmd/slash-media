-- =====================================================================
-- SLASH Phase 1: granular roles & permissions
-- * 20 newsroom/business roles from the specification (+ reader)
-- * permissions catalogue and an editable role → permission matrix
-- * existing helper functions now read the matrix, so every RLS policy
--   and workflow rule follows what the Super Admin configures
-- * privileged roles (requires_mfa) get no permissions until the session
--   is verified with MFA (aal2)
-- =====================================================================

create table public.roles (
  code          text primary key check (code ~ '^[a-z_]+$'),
  name          text not null,
  description   text,
  department    text not null default 'newsroom' check (department in ('administration','newsroom','business','community','public')),
  rank          int not null default 100,
  requires_mfa  boolean not null default false,
  is_system     boolean not null default false,
  created_at    timestamptz not null default now()
);

create table public.permissions (
  code         text primary key check (code ~ '^[a-z_]+\.[a-z_]+$'),
  module       text not null,
  name         text not null,
  description  text,
  sort_order   int not null default 100
);

create table public.role_permissions (
  role_code        text not null references public.roles(code) on delete cascade,
  permission_code  text not null references public.permissions(code) on delete cascade,
  granted_at       timestamptz not null default now(),
  granted_by       uuid default auth.uid(),
  primary key (role_code, permission_code)
);
create index role_permissions_perm_idx on public.role_permissions(permission_code);

insert into public.roles(code, name, description, department, rank, requires_mfa, is_system) values
  ('super_admin',           'Super Admin',           'Full control of the platform, roles and settings', 'administration', 1, true, true),
  ('editor_in_chief',       'Editor-in-Chief',       'Final editorial authority; manages staff',          'administration', 2, true, true),
  ('managing_editor',       'Managing Editor',       'Runs the newsroom day to day',                     'newsroom', 3, true, false),
  ('news_editor',           'News Editor',           'Reviews and publishes stories',                    'newsroom', 4, true, false),
  ('language_editor',       'Language Editor',       'Reviews and publishes one or more language editions','newsroom', 5, true, false),
  ('state_bureau_chief',    'State Bureau Chief',    'Reviews and approves stories from a state',        'newsroom', 6, false, false),
  ('district_bureau_chief', 'District Bureau Chief', 'Reviews and approves stories from a district',     'newsroom', 7, false, false),
  ('reporter',              'Reporter',              'Writes and submits stories',                       'newsroom', 10, false, false),
  ('stringer',              'Stringer',              'Part-time local reporter',                         'newsroom', 11, false, false),
  ('photojournalist',       'Photojournalist',       'Submits photo stories and images',                 'newsroom', 12, false, false),
  ('video_journalist',      'Video Journalist',      'Submits video stories',                            'newsroom', 13, false, false),
  ('translator',            'Translator',            'Prepares language editions of stories',            'newsroom', 14, false, false),
  ('fact_checker',          'Fact Checker',          'Verifies claims before publication',               'newsroom', 15, false, false),
  ('seo_editor',            'SEO Editor',            'Optimises headlines and metadata',                 'newsroom', 16, false, false),
  ('social_media_manager',  'Social Media Manager',  'Distributes stories on social channels',           'newsroom', 17, false, false),
  ('sales_manager',         'Sales Manager',         'Manages advertising clients and leads',            'business', 20, false, false),
  ('advertisement_manager', 'Advertisement Manager', 'Manages ad campaigns and placements',              'business', 21, false, false),
  ('finance_manager',       'Finance Manager',       'Manages invoices, payments and reports',           'business', 22, true, false),
  ('moderator',             'Moderator',             'Moderates reader comments and reports',            'community', 30, false, false),
  ('contributor',           'Contributor',           'External writer; submits drafts only',             'community', 31, false, false),
  ('reader',                'Reader',                'Public account with no newsroom access',           'public', 99, false, true);

insert into public.permissions(code, module, name, description, sort_order) values
  ('newsroom.access',     'Newsroom',  'Open the newsroom',            'Sign in to /newsroom',                             10),
  ('articles.create',     'Articles',  'Create stories',               'Write drafts and submit them',                     20),
  ('articles.view_all',   'Articles',  'View all stories',             'See other people''s drafts in their languages',    21),
  ('articles.edit_any',   'Articles',  'Edit any story',               'Edit stories written by others',                   22),
  ('articles.review',     'Articles',  'Review stories',               'Start review and request changes',                 23),
  ('articles.approve',    'Articles',  'Approve stories',              'Mark a story as approved',                         24),
  ('articles.publish',    'Articles',  'Publish & schedule',           'Put stories live or schedule them',                25),
  ('articles.unpublish',  'Articles',  'Unpublish stories',            'Take a live story down',                           26),
  ('articles.delete',     'Articles',  'Delete stories',               'Permanently delete any story',                     27),
  ('media.upload',        'Media',     'Upload media',                 'Upload images to the media library',               30),
  ('tips.manage',         'News tips', 'Manage news tips',             'Read and triage citizen tips',                     40),
  ('analytics.view',      'Analytics', 'View analytics',               'See readership numbers',                           50),
  ('comments.moderate',   'Community', 'Moderate comments',            'Approve or remove reader comments',                60),
  ('social.manage',       'Distribution','Manage social distribution', 'Schedule social posts',                            70),
  ('crm.manage',          'Business',  'Manage CRM',                   'Leads, clients and deals',                         80),
  ('ads.manage',          'Business',  'Manage advertisements',        'Campaigns, creatives and placements',              81),
  ('finance.view',        'Business',  'View finance',                 'Invoices, payments and reports',                   82),
  ('users.manage',        'Admin',     'Manage users',                 'Assign roles, languages and access',               90),
  ('audit.view',          'Admin',     'View audit log',               'See the security and editorial audit trail',       91),
  ('settings.manage',     'Admin',     'Manage settings',              'Languages, categories, site settings',             92),
  ('roles.manage',        'Admin',     'Manage roles & permissions',   'Edit this permission matrix',                      93);

-- Default matrix
insert into public.role_permissions(role_code, permission_code, granted_by)
select r, p, null from (values
  -- super admin: everything (added below)
  ('editor_in_chief', array['newsroom.access','articles.create','articles.view_all','articles.edit_any','articles.review','articles.approve','articles.publish','articles.unpublish','articles.delete','media.upload','tips.manage','analytics.view','comments.moderate','social.manage','crm.manage','ads.manage','finance.view','users.manage','audit.view','settings.manage']),
  ('managing_editor', array['newsroom.access','articles.create','articles.view_all','articles.edit_any','articles.review','articles.approve','articles.publish','articles.unpublish','media.upload','tips.manage','analytics.view','comments.moderate','social.manage']),
  ('news_editor',     array['newsroom.access','articles.create','articles.view_all','articles.edit_any','articles.review','articles.approve','articles.publish','articles.unpublish','media.upload','tips.manage','analytics.view','comments.moderate']),
  ('language_editor', array['newsroom.access','articles.create','articles.view_all','articles.edit_any','articles.review','articles.approve','articles.publish','articles.unpublish','media.upload','tips.manage','analytics.view']),
  ('state_bureau_chief',    array['newsroom.access','articles.create','articles.view_all','articles.edit_any','articles.review','articles.approve','media.upload','tips.manage','analytics.view']),
  ('district_bureau_chief', array['newsroom.access','articles.create','articles.view_all','articles.edit_any','articles.review','articles.approve','media.upload','tips.manage','analytics.view']),
  ('reporter',          array['newsroom.access','articles.create','media.upload','analytics.view']),
  ('stringer',          array['newsroom.access','articles.create','media.upload']),
  ('photojournalist',   array['newsroom.access','articles.create','media.upload']),
  ('video_journalist',  array['newsroom.access','articles.create','media.upload']),
  ('translator',        array['newsroom.access','articles.create','articles.view_all','media.upload']),
  ('fact_checker',      array['newsroom.access','articles.view_all','articles.review','analytics.view']),
  ('seo_editor',        array['newsroom.access','articles.view_all','analytics.view']),
  ('social_media_manager', array['newsroom.access','articles.view_all','analytics.view','social.manage']),
  ('sales_manager',     array['newsroom.access','analytics.view','crm.manage']),
  ('advertisement_manager', array['newsroom.access','analytics.view','ads.manage']),
  ('finance_manager',   array['newsroom.access','finance.view']),
  ('moderator',         array['newsroom.access','comments.moderate']),
  ('contributor',       array['newsroom.access','articles.create'])
) as m(r, perms), unnest(m.perms) as p;
insert into public.role_permissions(role_code, permission_code, granted_by)
select 'super_admin', code, null from public.permissions;

-- profiles.role now references roles
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_fkey foreign key (role) references public.roles(code) on update cascade;

-- ---------------------------------------------------------------------
-- Permission helpers
-- ---------------------------------------------------------------------
create or replace function public.mfa_satisfied()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select not r.requires_mfa from public.profiles p join public.roles r on r.code = p.role where p.id = auth.uid())
    or coalesce(auth.jwt()->>'aal', '') = 'aal2',
    false)
$$;

create or replace function public.has_permission(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join public.role_permissions rp on rp.role_code = p.role
    where p.id = auth.uid() and p.is_active and rp.permission_code = p_code
  ) and public.mfa_satisfied()
$$;

-- Existing helpers now follow the matrix (all RLS policies use these)
create or replace function public.is_newsroom()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_permission('newsroom.access')
$$;
create or replace function public.is_editor()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_permission('articles.review') or public.has_permission('articles.edit_any')
$$;
create or replace function public.can_publish()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_permission('articles.publish')
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_permission('users.manage')
$$;

-- My effective permissions (used by the app to show the right buttons)
create or replace function public.my_permissions()
returns table (permission_code text) language sql stable security definer set search_path = '' as $$
  select rp.permission_code from public.profiles p
  join public.role_permissions rp on rp.role_code = p.role
  where p.id = auth.uid() and p.is_active and public.mfa_satisfied()
$$;

-- ---------------------------------------------------------------------
-- Policies that referenced role names directly
-- ---------------------------------------------------------------------
drop policy "articles newsroom read" on public.articles;
create policy "articles newsroom read" on public.articles for select to authenticated
  using (author_id = (select auth.uid())
         or ((select public.has_permission('articles.view_all')) and public.has_language(language_code)));

drop policy "articles editor update" on public.articles;
create policy "articles editor update" on public.articles for update to authenticated
  using ((select public.has_permission('articles.edit_any')) and public.has_language(language_code))
  with check ((select public.has_permission('articles.edit_any')) and public.has_language(language_code));

drop policy "articles admin delete" on public.articles;
create policy "articles admin delete" on public.articles for delete to authenticated
  using ((select public.has_permission('articles.delete')) or (author_id = (select auth.uid()) and status = 'draft'));

drop policy "tips editors read" on public.news_tips;
drop policy "tips editors update" on public.news_tips;
create policy "tips managers read"   on public.news_tips for select to authenticated using ((select public.has_permission('tips.manage')));
create policy "tips managers update" on public.news_tips for update to authenticated
  using ((select public.has_permission('tips.manage'))) with check ((select public.has_permission('tips.manage')));

drop policy "audit admin read" on public.audit_logs;
create policy "audit read" on public.audit_logs for select to authenticated using ((select public.has_permission('audit.view')));

drop policy "daily views read" on public.article_views_daily;
create policy "daily views read" on public.article_views_daily for select to authenticated
  using ((select public.has_permission('analytics.view')));

drop policy "languages admin" on public.languages;
drop policy "categories admin" on public.categories;
drop policy "locations admin" on public.geographic_locations;
drop policy "settings admin" on public.site_settings;
create policy "languages admin"  on public.languages for all to authenticated
  using ((select public.has_permission('settings.manage'))) with check ((select public.has_permission('settings.manage')));
create policy "categories admin" on public.categories for all to authenticated
  using ((select public.has_permission('settings.manage'))) with check ((select public.has_permission('settings.manage')));
create policy "locations admin"  on public.geographic_locations for all to authenticated
  using ((select public.has_permission('settings.manage'))) with check ((select public.has_permission('settings.manage')));
create policy "settings admin"   on public.site_settings for all to authenticated
  using ((select public.has_permission('settings.manage'))) with check ((select public.has_permission('settings.manage')));

-- ---------------------------------------------------------------------
-- Workflow guard: approve / publish / unpublish follow the matrix
-- ---------------------------------------------------------------------
create or replace function public.articles_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_client    boolean := public.is_client_request();
  v_publisher boolean := public.can_publish();
  v_editor    boolean := public.is_editor();
  v_name      text;
begin
  new.updated_at := now();
  new.slug := lower(new.slug);
  if new.article_type = 'sponsored' then new.is_sponsored := true; end if;

  if tg_op = 'INSERT' then
    if v_client then
      if not public.has_permission('articles.create') then
        raise exception 'Your role cannot create stories';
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
    if new.id <> old.id or new.created_at <> old.created_at
       or (v_client and new.first_published_at is distinct from old.first_published_at) then
      raise exception 'Protected fields cannot be changed';
    end if;
    if v_client and not v_publisher and old.status in ('published','scheduled') then
      raise exception 'Only an editor with publishing rights can change a live or scheduled story';
    end if;
    if v_client and not v_publisher then
      new.author_id := old.author_id;
      new.is_featured := old.is_featured;
      new.published_at := old.published_at;
    end if;

    if v_client and new.status is distinct from old.status then
      if new.status in ('published','scheduled') and not v_publisher then
        raise exception 'Your role cannot publish or schedule stories';
      elsif new.status = 'unpublished' and not public.has_permission('articles.unpublish') then
        raise exception 'Your role cannot unpublish stories';
      elsif new.status = 'approved' and not (public.has_permission('articles.approve') or v_publisher) then
        raise exception 'Your role cannot approve stories';
      elsif new.status in ('in_review','changes_requested','archived') and not v_editor then
        raise exception 'Your role cannot review stories';
      elsif new.status in ('draft','submitted') and not v_editor then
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
revoke execute on function public.articles_guard() from public, anon, authenticated;

-- Profiles guard: use permissions; Super Admin grants stay with Super Admins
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
      if not public.has_permission('users.manage') then
        raise exception 'Only an administrator can change roles, access or coverage';
      end if;
      if (new.role = 'super_admin' or old.role = 'super_admin') and public.app_role() <> 'super_admin' then
        raise exception 'Only a Super Admin can grant or remove Super Admin';
      end if;
      if old.id = auth.uid() and (new.role <> old.role or new.is_active <> old.is_active) then
        raise exception 'You cannot change your own role or deactivate yourself';
      end if;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.profiles_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Matrix protection + audit
-- ---------------------------------------------------------------------
create or replace function public.role_permissions_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_request() then
    if (tg_op = 'DELETE' and old.role_code = 'super_admin') or (tg_op <> 'DELETE' and new.role_code = 'super_admin') then
      raise exception 'Super Admin permissions are fixed';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger role_permissions_guard before insert or update or delete on public.role_permissions
  for each row execute function public.role_permissions_guard();

create or replace function public.role_permissions_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.write_audit(case when tg_op = 'INSERT' then 'permission.granted' else 'permission.revoked' end,
    'role', coalesce(new.role_code, old.role_code), jsonb_build_object('permission', coalesce(new.permission_code, old.permission_code)));
  return coalesce(new, old);
end $$;
create trigger role_permissions_audit after insert or delete on public.role_permissions
  for each row execute function public.role_permissions_audit();

create or replace function public.roles_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_request() and old.is_system then
    if tg_op = 'DELETE' or new.code <> old.code then raise exception 'System roles cannot be renamed or deleted'; end if;
    if old.code = 'super_admin' and not new.requires_mfa then raise exception 'Super Admin always requires MFA'; end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger roles_guard before update or delete on public.roles
  for each row execute function public.roles_guard();

revoke execute on function public.role_permissions_guard() from public, anon, authenticated;
revoke execute on function public.role_permissions_audit() from public, anon, authenticated;
revoke execute on function public.roles_guard() from public, anon, authenticated;

alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;

create policy "roles read"        on public.roles for select to authenticated using (true);
create policy "roles manage"      on public.roles for update to authenticated
  using ((select public.has_permission('roles.manage'))) with check ((select public.has_permission('roles.manage')));
create policy "permissions read"  on public.permissions for select to authenticated using (true);
create policy "matrix read"       on public.role_permissions for select to authenticated using (true);
create policy "matrix grant"      on public.role_permissions for insert to authenticated with check ((select public.has_permission('roles.manage')));
create policy "matrix revoke"     on public.role_permissions for delete to authenticated using ((select public.has_permission('roles.manage')));

revoke all on public.roles, public.permissions, public.role_permissions from anon;

-- Authors who hold publish rights may also publish their own stories
drop policy "articles author update" on public.articles;
create policy "articles author update" on public.articles for update to authenticated
  using (author_id = (select auth.uid()) and (status in ('draft','submitted','changes_requested') or (select public.can_publish())))
  with check (author_id = (select auth.uid()) and (status in ('draft','submitted','changes_requested') or (select public.can_publish())));
