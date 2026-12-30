-- =====================================================================
-- SLASH Media Network — MVP core schema
-- Languages, categories, geography, profiles & roles, articles with an
-- enforced editorial workflow, versions, reviews, view analytics,
-- news tips, site settings and audit logs.
-- Every table has Row Level Security enabled.
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------
create table public.languages (
  code         text primary key check (code ~ '^[a-z]{2,10}$'),
  name         text not null,
  native_name  text not null,
  hreflang     text not null,
  dir          text not null default 'ltr' check (dir in ('ltr','rtl')),
  script       text not null default 'Deva',
  is_active    boolean not null default true,
  sort_order   int not null default 100,
  created_at   timestamptz not null default now()
);
comment on table public.languages is 'Language editions. code is also the URL prefix (/bho/, /hi/ …). Add rows to launch new editions without redevelopment.';

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  names       jsonb not null default '{}'::jsonb,
  parent_id   uuid references public.categories(id) on delete set null,
  sort_order  int not null default 100,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
comment on column public.categories.names is 'Localised names keyed by language code, e.g. {"hi":"बिहार","en":"Bihar"}.';

create table public.geographic_locations (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.geographic_locations(id) on delete restrict,
  level       text not null check (level in ('country','state','district','subdivision','block','panchayat','village')),
  slug        text not null check (slug ~ '^[a-z0-9-]+$'),
  names       jsonb not null default '{}'::jsonb,
  sort_order  int not null default 100,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (level, slug)
);
create index geographic_locations_parent_idx on public.geographic_locations(parent_id);

-- ---------------------------------------------------------------------
-- Profiles & roles
-- ---------------------------------------------------------------------
create table public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  email          text,
  full_name      text,
  display_name   text,
  bio            text,
  avatar_url     text,
  phone          text,
  role           text not null default 'reader' check (role in (
                   'super_admin','editor_in_chief','managing_editor','news_editor',
                   'language_editor','district_bureau_chief','reporter','stringer',
                   'fact_checker','seo_editor','moderator','contributor','reader')),
  languages      text[] not null default '{}',   -- empty = all languages
  district_ids   uuid[] not null default '{}',   -- coverage area for reporters / bureau chiefs
  reporter_code  text unique,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
comment on column public.profiles.languages is 'Language scope for editors. Empty array means every edition.';

-- Role helpers (SECURITY DEFINER so policies can read profiles without recursion)
create or replace function public.app_role()
returns text language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active
$$;

create or replace function public.is_newsroom()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.app_role() not in ('reader'), false)
$$;

create or replace function public.is_editor()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.app_role() in ('super_admin','editor_in_chief','managing_editor',
    'news_editor','language_editor','district_bureau_chief'), false)
$$;

create or replace function public.can_publish()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.app_role() in ('super_admin','editor_in_chief','managing_editor',
    'news_editor','language_editor'), false)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.app_role() in ('super_admin','editor_in_chief'), false)
$$;

create or replace function public.has_language(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select cardinality(p.languages) = 0 or p_code = any(p.languages)
                   from public.profiles p where p.id = auth.uid()), false)
$$;

-- Is the caller an end-user request (PostgREST) rather than a trusted backend/SQL editor?
create or replace function public.is_client_request()
returns boolean language sql stable set search_path = '' as $$
  select current_user in ('anon','authenticated')
$$;

-- ---------------------------------------------------------------------
-- Articles
-- ---------------------------------------------------------------------
create table public.articles (
  id                 uuid primary key default gen_random_uuid(),
  translation_group  uuid not null default gen_random_uuid(),
  language_code      text not null references public.languages(code),
  slug               text not null check (slug ~ '^[^[:space:]/?#%&]+$' and length(slug) <= 200),
  headline           text not null check (length(headline) between 3 and 300),
  subheadline        text check (length(subheadline) <= 500),
  summary            text check (length(summary) <= 1000),
  body               text not null default '' check (length(body) <= 200000),
  byline             text,
  cover_image_url    text,
  cover_caption      text,
  cover_credit       text,
  article_type       text not null default 'news' check (article_type in (
                       'news','breaking','live','interview','fact_check','opinion',
                       'explainer','ground_report','sponsored','long_form')),
  category_id        uuid references public.categories(id) on delete set null,
  location_id        uuid references public.geographic_locations(id) on delete set null,
  author_id          uuid not null default auth.uid() references public.profiles(id),
  status             text not null default 'draft' check (status in (
                       'draft','submitted','in_review','changes_requested','approved',
                       'scheduled','published','unpublished','archived')),
  is_breaking        boolean not null default false,
  is_featured        boolean not null default false,
  is_sponsored       boolean not null default false,
  source_attribution text,
  tags               text[] not null default '{}',
  seo_title          text check (length(seo_title) <= 120),
  seo_description    text check (length(seo_description) <= 320),
  scheduled_for      timestamptz,
  published_at       timestamptz,
  first_published_at timestamptz,
  corrections        jsonb not null default '[]'::jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  search             tsvector generated always as (
                       setweight(to_tsvector('simple', normalize(coalesce(headline,''), NFC)), 'A') ||
                       setweight(to_tsvector('simple', normalize(coalesce(summary,''), NFC)), 'B') ||
                       setweight(to_tsvector('simple', normalize(coalesce(body,''), NFC)), 'C')
                     ) stored,
  unique (language_code, slug),
  unique (translation_group, language_code),
  check (article_type <> 'sponsored' or is_sponsored)
);
create index articles_live_idx      on public.articles (language_code, status, published_at desc);
create index articles_category_idx  on public.articles (category_id, published_at desc);
create index articles_location_idx  on public.articles (location_id, published_at desc);
create index articles_author_idx    on public.articles (author_id, updated_at desc);
create index articles_status_idx    on public.articles (status, updated_at desc);
create index articles_search_idx    on public.articles using gin (search);
create index articles_headline_trgm on public.articles using gin (headline extensions.gin_trgm_ops);

-- Live = published, or scheduled and the time has arrived (no cron needed)
create or replace function public.article_is_live(p_status text, p_scheduled timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select p_status = 'published' or (p_status = 'scheduled' and p_scheduled <= now())
$$;

create table public.article_versions (
  id              uuid primary key default gen_random_uuid(),
  article_id      uuid not null references public.articles(id) on delete cascade,
  version_number  int not null,
  headline        text not null,
  subheadline     text,
  summary         text,
  body            text not null,
  status          text not null,
  edited_by       uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  unique (article_id, version_number)
);

create table public.editorial_reviews (
  id           uuid primary key default gen_random_uuid(),
  article_id   uuid not null references public.articles(id) on delete cascade,
  reviewer_id  uuid references public.profiles(id),
  from_status  text not null,
  to_status    text not null,
  note         text check (length(note) <= 4000),
  created_at   timestamptz not null default now()
);
create index editorial_reviews_article_idx on public.editorial_reviews(article_id, created_at desc);

-- View counts are kept out of articles so they can never be edited by clients.
create table public.article_stats (
  article_id  uuid primary key references public.articles(id) on delete cascade,
  view_count  bigint not null default 0,
  updated_at  timestamptz not null default now()
);

create table public.article_views_daily (
  article_id  uuid not null references public.articles(id) on delete cascade,
  day         date not null,
  views       int not null default 0,
  primary key (article_id, day)
);
create index article_views_daily_day_idx on public.article_views_daily(day);

-- ---------------------------------------------------------------------
-- News tips (citizen journalism)
-- ---------------------------------------------------------------------
create table public.news_tips (
  id               uuid primary key default gen_random_uuid(),
  reference_code   text not null unique default ('SL-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))),
  name             text check (length(name) <= 120),
  contact          text check (length(contact) <= 160),
  is_confidential  boolean not null default false,
  language_code    text references public.languages(code),
  district_id      uuid references public.geographic_locations(id),
  location_text    text check (length(location_text) <= 200),
  title            text not null check (length(title) between 5 and 200),
  details          text not null check (length(details) between 20 and 8000),
  status           text not null default 'new' check (status in ('new','reviewing','verified','rejected','converted')),
  assigned_to      uuid references public.profiles(id),
  internal_notes   text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index news_tips_status_idx on public.news_tips(status, created_at desc);

-- ---------------------------------------------------------------------
-- Settings & audit
-- ---------------------------------------------------------------------
create table public.site_settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles(id)
);

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  entity      text not null,
  entity_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs(entity, entity_id, created_at desc);

create or replace function public.write_audit(p_action text, p_entity text, p_id text, p_details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs(actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_id, coalesce(p_details, '{}'::jsonb))
$$;
revoke execute on function public.write_audit(text,text,text,jsonb) from public, anon, authenticated;
