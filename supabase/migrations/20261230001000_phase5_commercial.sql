-- =====================================================================
-- SLASH Phase 5: commercial operations
-- CRM (accounts, contacts, leads, pipeline, activities), advertising
-- (campaigns, creatives, targeting, serving, daily stats), advertiser
-- self-service, quotations / proforma / GST invoices, payments received,
-- expenses, support tickets. Money is stored in integer paise.
-- Internal finance reporting only — not statutory accounting.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Roles & permissions
-- ---------------------------------------------------------------------
insert into public.roles(code, name, description, department, rank, requires_mfa, is_system) values
  ('advertiser', 'Advertiser', 'Advertising client using the self-service portal (no newsroom access)', 'public', 98, false, true)
on conflict (code) do nothing;

insert into public.permissions(code, module, name, description, sort_order) values
  ('finance.manage', 'Business', 'Manage finance', 'Create quotations and invoices, record payments and expenses', 84),
  ('advertiser.portal', 'Business', 'Advertiser portal', 'Use the advertiser self-service portal', 85)
on conflict (code) do nothing;

insert into public.role_permissions(role_code, permission_code) values
  ('super_admin','finance.manage'), ('super_admin','advertiser.portal'),
  ('editor_in_chief','finance.manage'),
  ('finance_manager','finance.manage'), ('finance_manager','crm.manage'),
  ('sales_manager','ads.manage'),
  ('advertisement_manager','crm.manage'),
  ('advertiser','advertiser.portal')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- CRM
-- ---------------------------------------------------------------------
create table public.crm_accounts (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (length(name) between 2 and 200),
  account_type      text not null default 'advertiser' check (account_type in
                      ('advertiser','agency','corporate_partner','sponsor','institution','event_partner','subscriber','member','contributor','other')),
  gstin             text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$'),
  pan               text check (pan is null or pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  billing_address   text check (length(billing_address) <= 1000),
  state_code        text check (state_code is null or state_code ~ '^[0-9]{2}$'),
  email             text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone             text check (length(phone) <= 30),
  website           text check (website is null or website ~ '^https?://'),
  account_manager   uuid references public.profiles(id) on delete set null,
  consent_email     boolean not null default false,
  consent_whatsapp  boolean not null default false,
  unsubscribed_at   timestamptz,
  notes             text check (length(notes) <= 4000),
  is_active         boolean not null default true,
  created_by        uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index crm_accounts_name_idx on public.crm_accounts using gin (name extensions.gin_trgm_ops);

-- Portal users who belong to an advertiser / agency account
create table public.account_users (
  account_id  uuid not null references public.crm_accounts(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role        text not null default 'owner' check (role in ('owner','member')),
  created_at  timestamptz not null default now(),
  primary key (account_id, user_id)
);
create index account_users_user_idx on public.account_users(user_id);

create table public.crm_contacts (
  id                uuid primary key default gen_random_uuid(),
  account_id        uuid not null references public.crm_accounts(id) on delete cascade,
  name              text not null check (length(name) between 1 and 160),
  designation       text check (length(designation) <= 120),
  email             text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone             text check (length(phone) <= 30),
  is_primary        boolean not null default false,
  consent_email     boolean not null default false,
  consent_whatsapp  boolean not null default false,
  created_at        timestamptz not null default now()
);
create index crm_contacts_account_idx on public.crm_contacts(account_id);

create table public.crm_leads (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (length(title) between 3 and 200),
  module             text not null default 'advertising' check (module in
                       ('advertising','business','partnership','sponsorship','agency','subscription','membership','event','institutional','contributor')),
  source             text not null default 'other' check (source in ('website','advertiser_portal','referral','phone','whatsapp','walk_in','social','event','email','other')),
  stage              text not null default 'new' check (stage in ('new','contacted','qualified','proposal_sent','negotiation','won','lost')),
  account_id         uuid references public.crm_accounts(id) on delete set null,
  contact_name       text check (length(contact_name) <= 160),
  contact_phone      text check (length(contact_phone) <= 30),
  contact_email      text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  value_paise        bigint not null default 0 check (value_paise >= 0 and value_paise <= 100000000000),
  owner_id           uuid references public.profiles(id) on delete set null,
  next_follow_up_at  timestamptz,
  lost_reason        text check (length(lost_reason) <= 500),
  won_at             timestamptz,
  notes              text check (length(notes) <= 4000),
  created_by         uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index crm_leads_stage_idx on public.crm_leads(stage, updated_at desc);
create index crm_leads_follow_idx on public.crm_leads(owner_id, next_follow_up_at) where stage not in ('won','lost');

create table public.crm_activities (
  id           uuid primary key default gen_random_uuid(),
  lead_id      uuid references public.crm_leads(id) on delete cascade,
  account_id   uuid references public.crm_accounts(id) on delete cascade,
  kind         text not null default 'note' check (kind in ('note','call','email','whatsapp','meeting','proposal','stage_change')),
  body         text not null check (length(body) between 1 and 4000),
  created_by   uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  check (lead_id is not null or account_id is not null)
);
create index crm_activities_lead_idx on public.crm_activities(lead_id, created_at desc);
create index crm_activities_account_idx on public.crm_activities(account_id, created_at desc);

create or replace function public.crm_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger crm_accounts_touch before update on public.crm_accounts for each row execute function public.crm_touch();

-- Clients may edit only their own billing details and consent
create or replace function public.accounts_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_client_request() and not public.has_permission('crm.manage') and not public.has_permission('finance.manage') then
    if (new.account_type, new.account_manager, new.notes, new.is_active, new.created_by)
       is distinct from (old.account_type, old.account_manager, old.notes, old.is_active, old.created_by) then
      raise exception 'Only SLASH staff can change these account fields';
    end if;
    if new.consent_email is false and old.consent_email is true then new.unsubscribed_at := now(); end if;
  end if;
  return new;
end $$;
create trigger accounts_guard before update on public.crm_accounts for each row execute function public.accounts_guard();
revoke execute on function public.accounts_guard() from public, anon, authenticated;
revoke execute on function public.crm_touch() from public, anon, authenticated;

create or replace function public.leads_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.stage is distinct from old.stage then
    if new.stage = 'lost' and coalesce(trim(new.lost_reason), '') = '' then raise exception 'Give a reason when a lead is lost'; end if;
    if new.stage = 'won' then new.won_at := coalesce(new.won_at, now()); end if;
    insert into public.crm_activities(lead_id, account_id, kind, body)
    values (new.id, new.account_id, 'stage_change', replace(old.stage, '_', ' ') || ' → ' || replace(new.stage, '_', ' '));
  end if;
  if tg_op = 'UPDATE' and new.owner_id is not null and new.owner_id is distinct from old.owner_id then
    perform public.notify(new.owner_id, 'crm.lead', 'Lead assigned to you: ' || new.title, null, '/newsroom/crm/leads/' || new.id);
  end if;
  return new;
end $$;
create trigger leads_guard before update on public.crm_leads for each row execute function public.leads_guard();
revoke execute on function public.leads_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Advertising
-- ---------------------------------------------------------------------
create table public.ad_campaigns (
  id                 uuid primary key default gen_random_uuid(),
  account_id         uuid not null references public.crm_accounts(id) on delete restrict,
  name               text not null check (length(name) between 3 and 160),
  pricing_model      text not null default 'fixed' check (pricing_model in ('fixed','cpm','cpc','sponsorship','sponsored_content','annual')),
  rate_paise         bigint not null default 0 check (rate_paise >= 0),
  budget_paise       bigint not null default 0 check (budget_paise >= 0),
  start_at           timestamptz not null,
  end_at             timestamptz not null,
  status             text not null default 'draft' check (status in ('draft','pending_approval','active','paused','completed','rejected')),
  impression_limit   bigint check (impression_limit is null or impression_limit > 0),
  click_limit        bigint check (click_limit is null or click_limit > 0),
  frequency_cap      int not null default 0 check (frequency_cap between 0 and 50),
  languages          text[] not null default '{}',
  location_ids       uuid[] not null default '{}',
  category_ids       uuid[] not null default '{}',
  devices            text[] not null default '{}' check (devices <@ array['mobile','desktop']),
  notes              text check (length(notes) <= 2000),
  reject_reason      text check (length(reject_reason) <= 1000),
  approved_by        uuid references public.profiles(id) on delete set null,
  approved_at        timestamptz,
  created_by         uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (end_at > start_at)
);
create index ad_campaigns_status_idx on public.ad_campaigns(status, start_at, end_at);
create index ad_campaigns_account_idx on public.ad_campaigns(account_id);

create table public.ad_creatives (
  id            uuid primary key default gen_random_uuid(),
  campaign_id   uuid not null references public.ad_campaigns(id) on delete cascade,
  slot          text not null check (slot in ('homepage_banner','leaderboard','sidebar','article_inline','mobile_sticky','video','native','newsletter')),
  image_url     text check (image_url is null or image_url ~ '^https://'),
  video_url     text check (video_url is null or video_url ~ '^https://'),
  headline      text check (length(headline) <= 120),
  body          text check (length(body) <= 300),
  click_url     text not null check (click_url ~ '^https?://'),
  alt           text check (length(alt) <= 200),
  weight        int not null default 1 check (weight between 1 and 100),
  status        text not null default 'pending' check (status in ('pending','approved','rejected')),
  reject_reason text check (length(reject_reason) <= 500),
  created_by    uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (image_url is not null or video_url is not null or headline is not null)
);
create index ad_creatives_campaign_idx on public.ad_creatives(campaign_id);
create index ad_creatives_slot_idx on public.ad_creatives(slot) where status = 'approved';

create table public.ad_stats_daily (
  creative_id  uuid not null references public.ad_creatives(id) on delete cascade,
  day          date not null,
  impressions  bigint not null default 0,
  clicks       bigint not null default 0,
  primary key (creative_id, day)
);

create or replace function public.campaigns_guard()
returns trigger language plpgsql set search_path = '' as $$
declare v_staff boolean;
begin
  new.updated_at := now();
  if not public.is_client_request() then return new; end if;
  v_staff := public.has_permission('ads.manage');
  if v_staff then
    if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
      if not exists (select 1 from public.ad_creatives c where c.campaign_id = new.id and c.status = 'approved') and tg_op = 'UPDATE' then
        raise exception 'Approve at least one creative before the campaign goes live';
      end if;
      new.approved_by := coalesce(new.approved_by, auth.uid()); new.approved_at := coalesce(new.approved_at, now());
    end if;
    if new.status = 'rejected' and coalesce(trim(new.reject_reason), '') = '' then raise exception 'Give a reason for rejecting'; end if;
    return new;
  end if;
  -- advertiser
  if not exists (select 1 from public.account_users au where au.account_id = new.account_id and au.user_id = auth.uid()) then
    raise exception 'Not your account';
  end if;
  if tg_op = 'INSERT' then
    if new.status not in ('draft','pending_approval') then raise exception 'New campaigns start as a draft'; end if;
    new.rate_paise := 0; new.approved_by := null; new.approved_at := null; new.reject_reason := null;
    return new;
  end if;
  if new.account_id <> old.account_id then raise exception 'Account cannot change'; end if;
  if (new.rate_paise, new.approved_by, new.approved_at, new.reject_reason, new.pricing_model)
     is distinct from (old.rate_paise, old.approved_by, old.approved_at, old.reject_reason, old.pricing_model) then
    raise exception 'Pricing and approval are set by SLASH';
  end if;
  if old.status in ('active','paused') then
    if new.status not in ('active','paused') or (new.status = 'active' and old.status = 'paused' and old.approved_at is null) then
      raise exception 'You can only pause or resume a live campaign';
    end if;
    if (new.name, new.start_at, new.languages, new.location_ids, new.category_ids, new.devices, new.budget_paise, new.impression_limit)
       is distinct from (old.name, old.start_at, old.languages, old.location_ids, old.category_ids, old.devices, old.budget_paise, old.impression_limit) then
      raise exception 'Ask SLASH to change a live campaign';
    end if;
    return new;
  end if;
  if old.status in ('completed') then raise exception 'This campaign has ended'; end if;
  if new.status not in ('draft','pending_approval') then raise exception 'SLASH approves campaigns before they go live'; end if;
  return new;
end $$;
create trigger campaigns_guard before insert or update on public.ad_campaigns for each row execute function public.campaigns_guard();
revoke execute on function public.campaigns_guard() from public, anon, authenticated;

create or replace function public.campaigns_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.status = 'pending_approval' and (tg_op = 'INSERT' or old.status <> 'pending_approval') then
    perform public.notify_holders('ads.manage', 'ads.approval', 'Campaign waiting for approval: ' || new.name, null, '/newsroom/ads/' || new.id);
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    for r in select user_id from public.account_users where account_id = new.account_id loop
      perform public.notify(r.user_id, 'ads.status', 'Campaign ' || replace(new.status, '_', ' ') || ': ' || new.name, new.reject_reason, '/advertiser/campaigns/' || new.id);
    end loop;
    perform public.write_audit('ads.campaign_' || new.status, 'ad_campaign', new.id::text, jsonb_build_object('from', old.status));
  end if;
  return new;
end $$;
create trigger campaigns_notify after insert or update on public.ad_campaigns for each row execute function public.campaigns_notify();
revoke execute on function public.campaigns_notify() from public, anon, authenticated;

create or replace function public.creatives_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not public.is_client_request() then return new; end if;
  if public.has_permission('ads.manage') then
    if new.status = 'rejected' and coalesce(trim(new.reject_reason), '') = '' then raise exception 'Give a reason for rejecting'; end if;
    return new;
  end if;
  if not exists (select 1 from public.ad_campaigns c join public.account_users au on au.account_id = c.account_id
                 where c.id = new.campaign_id and au.user_id = auth.uid()) then
    raise exception 'Not your campaign';
  end if;
  -- any advertiser change sends the creative back for review
  new.status := 'pending'; new.reject_reason := null;
  return new;
end $$;
create trigger creatives_guard before insert or update on public.ad_creatives for each row execute function public.creatives_guard();
revoke execute on function public.creatives_guard() from public, anon, authenticated;

-- Which ad to show in a slot (public). Returns display fields only.
create or replace function public.serve_ads(p_slot text, p_lang text default null, p_location uuid default null,
                                            p_category uuid default null, p_device text default null, p_limit int default 1)
returns table (creative_id uuid, slot text, image_url text, video_url text, headline text, body text, alt text, frequency_cap int)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slot, c.image_url, c.video_url, c.headline, c.body, c.alt, k.frequency_cap
    from public.ad_creatives c
    join public.ad_campaigns k on k.id = c.campaign_id
    left join lateral (select coalesce(sum(s.impressions), 0) as imp, coalesce(sum(s.clicks), 0) as clk
                         from public.ad_stats_daily s join public.ad_creatives c2 on c2.id = s.creative_id
                        where c2.campaign_id = k.id) t on true
   where c.slot = p_slot and c.status = 'approved' and k.status = 'active'
     and now() between k.start_at and k.end_at
     and (k.impression_limit is null or t.imp < k.impression_limit)
     and (k.click_limit is null or t.clk < k.click_limit)
     and (cardinality(k.languages) = 0 or p_lang = any(k.languages))
     and (cardinality(k.location_ids) = 0 or p_location = any(k.location_ids))
     and (cardinality(k.category_ids) = 0 or p_category = any(k.category_ids))
     and (cardinality(k.devices) = 0 or p_device = any(k.devices))
   order by random() * c.weight desc
   limit least(greatest(coalesce(p_limit, 1), 1), 5)
$$;

-- Count impressions (batched, public). Unknown or non-live creatives are ignored.
create or replace function public.record_ad_impressions(p_creatives uuid[])
returns void language sql security definer set search_path = '' as $$
  insert into public.ad_stats_daily(creative_id, day, impressions)
  select c.id, (now() at time zone 'Asia/Kolkata')::date, 1
    from public.ad_creatives c join public.ad_campaigns k on k.id = c.campaign_id
   where c.id = any(p_creatives[1:10]) and c.status = 'approved' and k.status = 'active'
  on conflict (creative_id, day) do update set impressions = public.ad_stats_daily.impressions + 1
$$;

-- Count a click and return where to send the reader (public)
create or replace function public.ad_click(p_creative uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_url text;
begin
  select c.click_url into v_url from public.ad_creatives c join public.ad_campaigns k on k.id = c.campaign_id
   where c.id = p_creative and c.status = 'approved';
  if v_url is null then return null; end if;
  insert into public.ad_stats_daily(creative_id, day, clicks) values (p_creative, (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (creative_id, day) do update set clicks = public.ad_stats_daily.clicks + 1;
  return v_url;
end $$;

-- Advertiser self-signup: creates the account, links the user, logs a CRM lead
create or replace function public.register_advertiser(p_company text, p_contact text, p_phone text, p_gstin text default null,
                                                     p_address text default null, p_state text default null, p_website text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_role text; v_acc uuid;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select role into v_role from public.profiles where id = v_uid;
  select account_id into v_acc from public.account_users where user_id = v_uid limit 1;
  if v_acc is not null then return v_acc; end if;
  insert into public.crm_accounts(name, account_type, gstin, billing_address, state_code, phone, website, email, created_by)
  values (trim(p_company), 'advertiser', nullif(upper(trim(p_gstin)), ''), nullif(trim(p_address), ''), nullif(p_state, ''),
          nullif(trim(p_phone), ''), nullif(trim(p_website), ''), (select email from public.profiles where id = v_uid), v_uid)
  returning id into v_acc;
  insert into public.account_users(account_id, user_id, role) values (v_acc, v_uid, 'owner');
  insert into public.crm_contacts(account_id, name, email, phone, is_primary)
  values (v_acc, coalesce(nullif(trim(p_contact), ''), trim(p_company)), (select email from public.profiles where id = v_uid), nullif(trim(p_phone), ''), true);
  if v_role = 'reader' then update public.profiles set role = 'advertiser' where id = v_uid; end if;
  insert into public.crm_leads(title, module, source, stage, account_id, contact_name, contact_phone, contact_email)
  values ('Advertiser signup: ' || trim(p_company), 'advertising', 'advertiser_portal', 'new', v_acc, p_contact, p_phone,
          (select email from public.profiles where id = v_uid));
  perform public.notify_holders('crm.manage', 'crm.lead', 'New advertiser signed up: ' || trim(p_company), null, '/newsroom/crm/accounts/' || v_acc);
  return v_acc;
end $$;

-- ---------------------------------------------------------------------
-- Quotations, proforma and GST invoices
-- ---------------------------------------------------------------------
create table public.doc_sequences (
  doc_type  text not null,
  fy        text not null,
  last_no   int not null default 0,
  primary key (doc_type, fy)
);

create table public.invoices (
  id                 uuid primary key default gen_random_uuid(),
  doc_type           text not null check (doc_type in ('quotation','proforma','tax_invoice')),
  number             text unique,
  account_id         uuid not null references public.crm_accounts(id) on delete restrict,
  campaign_id        uuid references public.ad_campaigns(id) on delete set null,
  lead_id            uuid references public.crm_leads(id) on delete set null,
  source_id          uuid references public.invoices(id) on delete set null,
  issue_date         date not null default (now() at time zone 'Asia/Kolkata')::date,
  due_date           date,
  valid_until        date,
  place_of_supply    text check (place_of_supply is null or place_of_supply ~ '^[0-9]{2}$'),
  seller_state       text not null default '10' check (seller_state ~ '^[0-9]{2}$'),
  revenue_source     text not null default 'direct_ads' check (revenue_source in
                       ('direct_ads','programmatic','sponsored_content','subscriptions','events','partnerships','syndication','newsletter','brand_collab','other')),
  status             text not null default 'draft' check (status in ('draft','sent','accepted','rejected','partially_paid','paid','cancelled')),
  subtotal_paise     bigint not null default 0,
  cgst_paise         bigint not null default 0,
  sgst_paise         bigint not null default 0,
  igst_paise         bigint not null default 0,
  total_paise        bigint not null default 0,
  paid_paise         bigint not null default 0,
  notes              text check (length(notes) <= 2000),
  terms              text check (length(terms) <= 4000),
  cancel_reason      text check (length(cancel_reason) <= 500),
  created_by         uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index invoices_account_idx on public.invoices(account_id, issue_date desc);
create index invoices_status_idx on public.invoices(doc_type, status, issue_date desc);

create table public.invoice_items (
  id           uuid primary key default gen_random_uuid(),
  invoice_id   uuid not null references public.invoices(id) on delete cascade,
  position     int not null default 1,
  description  text not null check (length(description) between 1 and 500),
  hsn_sac      text not null default '998365' check (hsn_sac ~ '^[0-9]{4,8}$'),
  quantity     numeric(12,2) not null default 1 check (quantity > 0),
  rate_paise   bigint not null check (rate_paise >= 0),
  gst_rate     numeric(4,2) not null default 18 check (gst_rate in (0, 5, 12, 18, 28)),
  amount_paise bigint generated always as (round(quantity * rate_paise)::bigint) stored
);
create index invoice_items_invoice_idx on public.invoice_items(invoice_id, position);

-- Indian financial year label, e.g. 2026-27
create or replace function public.fy_label(d date)
returns text language sql immutable set search_path = '' as $$
  select case when extract(month from d) >= 4
              then extract(year from d)::int || '-' || lpad(((extract(year from d)::int + 1) % 100)::text, 2, '0')
              else (extract(year from d)::int - 1) || '-' || lpad((extract(year from d)::int % 100)::text, 2, '0') end
$$;

create or replace function public.next_doc_number(p_type text, p_date date)
returns text language plpgsql security definer set search_path = '' as $$
declare v_fy text := public.fy_label(p_date); v_no int;
begin
  if auth.uid() is not null and not public.has_permission('finance.manage') then
    raise exception 'Only finance can issue numbered documents';
  end if;
  insert into public.doc_sequences(doc_type, fy, last_no) values (p_type, v_fy, 1)
  on conflict (doc_type, fy) do update set last_no = public.doc_sequences.last_no + 1
  returning last_no into v_no;
  return 'SL/' || case p_type when 'quotation' then 'QT' when 'proforma' then 'PI' when 'receipt' then 'RCPT' else 'INV' end || '/' || v_fy || '/' || lpad(v_no::text, 4, '0');
end $$;
revoke execute on function public.next_doc_number(text, date) from public, anon;
grant execute on function public.next_doc_number(text, date) to authenticated;

create or replace function public.invoice_recalc(p_invoice uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_inter boolean; v_sub bigint; v_tax bigint;
begin
  select coalesce(i.place_of_supply, a.state_code, i.seller_state) <> i.seller_state into v_inter
    from public.invoices i join public.crm_accounts a on a.id = i.account_id where i.id = p_invoice;
  select coalesce(sum(amount_paise), 0), coalesce(sum(round(amount_paise * gst_rate / 100)), 0)::bigint
    into v_sub, v_tax from public.invoice_items where invoice_id = p_invoice;
  update public.invoices set subtotal_paise = v_sub,
         igst_paise = case when v_inter then v_tax else 0 end,
         cgst_paise = case when v_inter then 0 else v_tax / 2 end,
         sgst_paise = case when v_inter then 0 else v_tax - v_tax / 2 end,
         total_paise = v_sub + v_tax, updated_at = now()
   where id = p_invoice;
end $$;
revoke execute on function public.invoice_recalc(uuid) from public, anon, authenticated;

create or replace function public.invoices_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.number := coalesce(new.number, public.next_doc_number(new.doc_type, new.issue_date));
    new.place_of_supply := coalesce(new.place_of_supply, (select state_code from public.crm_accounts where id = new.account_id));
    new.paid_paise := 0;
    if new.doc_type = 'tax_invoice' and new.due_date is null then new.due_date := new.issue_date + 15; end if;
    if new.doc_type = 'quotation' and new.valid_until is null then new.valid_until := new.issue_date + 30; end if;
    return new;
  end if;
  if new.doc_type <> old.doc_type or new.number <> old.number or new.account_id <> old.account_id then
    raise exception 'Document type, number and client cannot change; create a new document instead';
  end if;
  if old.status = 'cancelled' then raise exception 'This document is cancelled'; end if;
  if new.status = 'cancelled' and coalesce(trim(new.cancel_reason), '') = '' then raise exception 'Give a reason for cancelling'; end if;
  if new.status = 'cancelled' and old.paid_paise > 0 then raise exception 'Payments are recorded against this invoice; it cannot be cancelled'; end if;
  if old.doc_type = 'tax_invoice' and old.status <> 'draft' and
     (new.issue_date, new.place_of_supply, new.seller_state) is distinct from (old.issue_date, old.place_of_supply, old.seller_state) then
    raise exception 'An issued tax invoice cannot be edited; cancel it and issue a new one';
  end if;
  return new;
end $$;
create trigger invoices_guard before insert or update on public.invoices for each row execute function public.invoices_guard();
revoke execute on function public.invoices_guard() from public, anon, authenticated;

create or replace function public.invoices_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('finance.' || new.doc_type || '_created', 'invoice', new.id::text, jsonb_build_object('number', new.number));
  elsif new.status is distinct from old.status then
    perform public.write_audit('finance.invoice_' || new.status, 'invoice', new.id::text, jsonb_build_object('number', new.number, 'from', old.status, 'total_paise', new.total_paise));
  end if;
  return new;
end $$;
create trigger invoices_audit after insert or update on public.invoices for each row execute function public.invoices_audit();

create or replace function public.invoices_resupply()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.place_of_supply, new.seller_state) is distinct from (old.place_of_supply, old.seller_state) then perform public.invoice_recalc(new.id); end if;
  return null;
end $$;
create trigger invoices_resupply after update on public.invoices for each row execute function public.invoices_resupply();
revoke execute on function public.invoices_resupply() from public, anon, authenticated;
revoke execute on function public.invoices_audit() from public, anon, authenticated;

create or replace function public.items_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_inv public.invoices;
begin
  select * into v_inv from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  if v_inv.status = 'cancelled' or (v_inv.doc_type = 'tax_invoice' and v_inv.status <> 'draft') then
    raise exception 'Items of an issued tax invoice cannot change';
  end if;
  return coalesce(new, old);
end $$;
create trigger items_guard before insert or update or delete on public.invoice_items for each row execute function public.items_guard();
revoke execute on function public.items_guard() from public, anon, authenticated;

create or replace function public.items_recalc()
returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.invoice_recalc(coalesce(new.invoice_id, old.invoice_id)); return null; end $$;
create trigger items_recalc after insert or update or delete on public.invoice_items for each row execute function public.items_recalc();
revoke execute on function public.items_recalc() from public, anon, authenticated;

-- Quotation → proforma → tax invoice (copies items)
create or replace function public.convert_invoice(p_source uuid, p_to text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_src public.invoices; v_id uuid;
begin
  if not public.has_permission('finance.manage') then raise exception 'Only finance can convert documents'; end if;
  select * into v_src from public.invoices where id = p_source;
  if v_src.id is null then raise exception 'Document not found'; end if;
  if v_src.status in ('cancelled','rejected') then raise exception 'Cannot convert a % document', v_src.status; end if;
  if not ((v_src.doc_type = 'quotation' and p_to in ('proforma','tax_invoice')) or (v_src.doc_type = 'proforma' and p_to = 'tax_invoice')) then
    raise exception 'Cannot convert % to %', v_src.doc_type, p_to;
  end if;
  insert into public.invoices(doc_type, account_id, campaign_id, lead_id, source_id, place_of_supply, seller_state, revenue_source, notes, terms)
  values (p_to, v_src.account_id, v_src.campaign_id, v_src.lead_id, v_src.id, v_src.place_of_supply, v_src.seller_state, v_src.revenue_source, v_src.notes, v_src.terms)
  returning id into v_id;
  insert into public.invoice_items(invoice_id, position, description, hsn_sac, quantity, rate_paise, gst_rate)
  select v_id, position, description, hsn_sac, quantity, rate_paise, gst_rate from public.invoice_items where invoice_id = p_source;
  if v_src.doc_type = 'quotation' and v_src.status in ('draft','sent') then update public.invoices set status = 'accepted' where id = p_source; end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Payments received, expenses
-- ---------------------------------------------------------------------
create table public.payments_received (
  id              uuid primary key default gen_random_uuid(),
  invoice_id      uuid not null references public.invoices(id) on delete restrict,
  amount_paise    bigint not null check (amount_paise > 0),
  method          text not null check (method in ('upi','bank_transfer','cash','cheque','card','gateway','other')),
  reference       text check (length(reference) <= 120),
  received_on     date not null default (now() at time zone 'Asia/Kolkata')::date,
  status          text not null default 'confirmed' check (status in ('submitted','confirmed','rejected')),
  receipt_number  text unique,
  note            text check (length(note) <= 500),
  recorded_by     uuid default auth.uid() references public.profiles(id) on delete set null,
  confirmed_by    uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index payments_received_invoice_idx on public.payments_received(invoice_id);

-- SECURITY INVOKER on purpose: it must see whether the caller is a client (is_client_request)
create or replace function public.payments_received_guard()
returns trigger language plpgsql set search_path = '' as $$
declare v_inv public.invoices;
begin
  select * into v_inv from public.invoices where id = new.invoice_id;
  if tg_op = 'INSERT' then
    if v_inv.doc_type = 'quotation' then raise exception 'Record payments against a proforma or tax invoice'; end if;
    if v_inv.status in ('cancelled','draft') then raise exception 'Issue the invoice before recording a payment'; end if;
    if public.is_client_request() and not public.has_permission('finance.manage') then
      -- advertiser reporting a UTR: always waits for finance to confirm
      if not exists (select 1 from public.account_users au where au.account_id = v_inv.account_id and au.user_id = auth.uid()) then
        raise exception 'Not your invoice';
      end if;
      new.status := 'submitted'; new.confirmed_by := null;
    end if;
  elsif public.is_client_request() and not public.has_permission('finance.manage') then
    raise exception 'Only finance can change payments';
  elsif old.status = 'confirmed' and new.status <> 'confirmed' then
    raise exception 'A confirmed payment cannot be undone; record a correction note instead';
  end if;
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status <> 'confirmed') then
    if v_inv.paid_paise + new.amount_paise > v_inv.total_paise then raise exception 'Payment is more than the balance due'; end if;
    new.confirmed_by := coalesce(new.confirmed_by, auth.uid());
    new.receipt_number := coalesce(new.receipt_number, public.next_doc_number('receipt', new.received_on));
  end if;
  return new;
end $$;
create trigger payments_received_guard before insert or update on public.payments_received for each row execute function public.payments_received_guard();
revoke execute on function public.payments_received_guard() from public, anon, authenticated;

create or replace function public.payments_received_apply()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_paid bigint; v_total bigint; v_inv public.invoices;
begin
  select coalesce(sum(amount_paise), 0) into v_paid from public.payments_received where invoice_id = new.invoice_id and status = 'confirmed';
  select * into v_inv from public.invoices where id = new.invoice_id;
  update public.invoices set paid_paise = v_paid,
         status = case when v_paid >= total_paise and total_paise > 0 then 'paid' when v_paid > 0 then 'partially_paid' else status end
   where id = new.invoice_id;
  if new.status = 'submitted' and tg_op = 'INSERT' then
    perform public.notify_holders('finance.manage', 'finance.payment', 'Client reported a payment: ' || v_inv.number,
      '₹' || (new.amount_paise / 100.0)::text || ' · ' || coalesce(new.reference, ''), '/newsroom/finance/invoices/' || new.invoice_id);
  end if;
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status <> 'confirmed') then
    perform public.write_audit('finance.payment_confirmed', 'invoice', new.invoice_id::text,
      jsonb_build_object('amount_paise', new.amount_paise, 'receipt', new.receipt_number, 'reference', new.reference));
  end if;
  return null;
end $$;
create trigger payments_received_apply after insert or update on public.payments_received for each row execute function public.payments_received_apply();
revoke execute on function public.payments_received_apply() from public, anon, authenticated;

create table public.expenses (
  id             uuid primary key default gen_random_uuid(),
  spent_on       date not null default (now() at time zone 'Asia/Kolkata')::date,
  category       text not null check (category in ('salaries','rent','travel','equipment','software','marketing','production','commission','utilities','legal','other')),
  vendor         text check (length(vendor) <= 160),
  description    text not null check (length(description) between 2 and 500),
  amount_paise   bigint not null check (amount_paise > 0),
  gst_paise      bigint not null default 0 check (gst_paise >= 0),
  payment_method text check (payment_method in ('upi','bank_transfer','cash','cheque','card','other')),
  reference      text check (length(reference) <= 120),
  campaign_id    uuid references public.ad_campaigns(id) on delete set null,
  recorded_by    uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index expenses_date_idx on public.expenses(spent_on desc);

create or replace function public.expenses_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.write_audit('finance.expense_' || lower(tg_op), 'expense', coalesce(new.id, old.id)::text,
    jsonb_build_object('amount_paise', coalesce(new.amount_paise, old.amount_paise), 'category', coalesce(new.category, old.category)));
  return coalesce(new, old);
end $$;
create trigger expenses_audit after insert or update or delete on public.expenses for each row execute function public.expenses_audit();
revoke execute on function public.expenses_audit() from public, anon, authenticated;

-- Monthly summary for the finance dashboard (cash basis: payments confirmed, expenses and reporter payouts by date)
create or replace function public.finance_monthly(p_months int default 12)
returns table (month date, revenue_paise bigint, expenses_paise bigint, reporter_paise bigint, invoiced_paise bigint)
language sql stable security invoker set search_path = '' as $$
  with m as (select (date_trunc('month', (now() at time zone 'Asia/Kolkata')) - make_interval(months => g))::date as month
               from generate_series(0, least(greatest(p_months, 1), 36) - 1) g)
  select m.month,
    coalesce((select sum(amount_paise) from public.payments_received p where p.status = 'confirmed' and date_trunc('month', p.received_on) = m.month), 0)::bigint,
    coalesce((select sum(amount_paise + gst_paise) from public.expenses e where date_trunc('month', e.spent_on) = m.month), 0)::bigint,
    coalesce((select sum(round(amount * 100)) from public.reporter_payments r where r.status = 'paid' and date_trunc('month', (r.paid_at at time zone 'Asia/Kolkata')) = m.month), 0)::bigint,
    coalesce((select sum(total_paise) from public.invoices i where i.doc_type = 'tax_invoice' and i.status not in ('draft','cancelled') and date_trunc('month', i.issue_date) = m.month), 0)::bigint
  from m order by m.month desc
$$;

-- ---------------------------------------------------------------------
-- Support tickets (advertisers and other clients)
-- ---------------------------------------------------------------------
create table public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references public.crm_accounts(id) on delete cascade,
  subject     text not null check (length(subject) between 3 and 200),
  category    text not null default 'general' check (category in ('general','campaign','billing','technical','other')),
  status      text not null default 'open' check (status in ('open','waiting_client','resolved','closed')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table public.ticket_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets(id) on delete cascade,
  body        text not null check (length(body) between 1 and 4000),
  is_staff    boolean not null default false,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index ticket_messages_ticket_idx on public.ticket_messages(ticket_id, created_at);

create or replace function public.ticket_messages_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_t public.support_tickets; r record;
begin
  select * into v_t from public.support_tickets where id = new.ticket_id;
  new.is_staff := public.has_permission('crm.manage');
  update public.support_tickets set updated_at = now(), status = case when new.is_staff then 'waiting_client' else 'open' end where id = new.ticket_id;
  if new.is_staff then
    for r in select user_id from public.account_users where account_id = v_t.account_id loop
      perform public.notify(r.user_id, 'ticket.reply', 'SLASH replied: ' || v_t.subject, left(new.body, 140), '/advertiser/support');
    end loop;
  else
    perform public.notify_holders('crm.manage', 'ticket.new', 'Client message: ' || v_t.subject, left(new.body, 140), '/newsroom/crm/accounts/' || v_t.account_id);
  end if;
  return new;
end $$;
create trigger ticket_messages_guard before insert on public.ticket_messages for each row execute function public.ticket_messages_guard();
revoke execute on function public.ticket_messages_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Settings: billing identity and rate card (filled in by the owner)
-- ---------------------------------------------------------------------
insert into public.site_settings(key, value) values
  ('billing', '{"legal_name":"","gstin":"","pan":"","address":"","state_code":"10","email":"","phone":"","bank_name":"","account_name":"","account_number":"","ifsc":"","upi_id":"","invoice_terms":"Payment due within 15 days. Subject to Bihar jurisdiction."}'),
  ('ad_rate_card', '{"currency":"INR","gst_rate":18,"slots":{"homepage_banner":{"per_day_paise":0,"cpm_paise":0},"leaderboard":{"per_day_paise":0,"cpm_paise":0},"sidebar":{"per_day_paise":0,"cpm_paise":0},"article_inline":{"per_day_paise":0,"cpm_paise":0},"mobile_sticky":{"per_day_paise":0,"cpm_paise":0},"video":{"per_day_paise":0,"cpm_paise":0},"native":{"per_day_paise":0,"cpm_paise":0},"newsletter":{"per_day_paise":0,"cpm_paise":0}}}')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
create or replace function public.is_account_member(p_account uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.account_users where account_id = p_account and user_id = auth.uid())
$$;

alter table public.crm_accounts enable row level security;
alter table public.account_users enable row level security;
alter table public.crm_contacts enable row level security;
alter table public.crm_leads enable row level security;
alter table public.crm_activities enable row level security;
alter table public.ad_campaigns enable row level security;
alter table public.ad_creatives enable row level security;
alter table public.ad_stats_daily enable row level security;
alter table public.doc_sequences enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments_received enable row level security;
alter table public.expenses enable row level security;
alter table public.support_tickets enable row level security;
alter table public.ticket_messages enable row level security;

-- CRM staff: crm.manage (read also for ads.manage / finance roles)
create policy "accounts read" on public.crm_accounts for select to authenticated
  using ((select public.has_permission('crm.manage')) or (select public.has_permission('ads.manage')) or (select public.has_permission('finance.view'))
         or public.is_account_member(id));
create policy "accounts write" on public.crm_accounts for insert to authenticated with check ((select public.has_permission('crm.manage')) or (select public.has_permission('finance.manage')));
create policy "accounts update" on public.crm_accounts for update to authenticated
  using ((select public.has_permission('crm.manage')) or (select public.has_permission('finance.manage')) or public.is_account_member(id))
  with check ((select public.has_permission('crm.manage')) or (select public.has_permission('finance.manage')) or public.is_account_member(id));
create policy "account users read" on public.account_users for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('crm.manage')));
create policy "account users manage" on public.account_users for all to authenticated
  using ((select public.has_permission('crm.manage'))) with check ((select public.has_permission('crm.manage')));
create policy "contacts read" on public.crm_contacts for select to authenticated
  using ((select public.has_permission('crm.manage')) or (select public.has_permission('finance.view')) or public.is_account_member(account_id));
create policy "contacts write" on public.crm_contacts for all to authenticated
  using ((select public.has_permission('crm.manage'))) with check ((select public.has_permission('crm.manage')));
create policy "leads crm" on public.crm_leads for all to authenticated
  using ((select public.has_permission('crm.manage'))) with check ((select public.has_permission('crm.manage')));
create policy "activities crm" on public.crm_activities for all to authenticated
  using ((select public.has_permission('crm.manage'))) with check ((select public.has_permission('crm.manage')) and created_by = (select auth.uid()));

-- Ads: staff with ads.manage; advertisers see and edit their own
create policy "campaigns read" on public.ad_campaigns for select to authenticated
  using ((select public.has_permission('ads.manage')) or (select public.has_permission('crm.manage')) or (select public.has_permission('finance.view')) or public.is_account_member(account_id));
create policy "campaigns insert" on public.ad_campaigns for insert to authenticated
  with check ((select public.has_permission('ads.manage')) or public.is_account_member(account_id));
create policy "campaigns update" on public.ad_campaigns for update to authenticated
  using ((select public.has_permission('ads.manage')) or public.is_account_member(account_id))
  with check ((select public.has_permission('ads.manage')) or public.is_account_member(account_id));
create policy "creatives read" on public.ad_creatives for select to authenticated
  using ((select public.has_permission('ads.manage')) or exists (select 1 from public.ad_campaigns c where c.id = campaign_id and public.is_account_member(c.account_id)));
create policy "creatives write" on public.ad_creatives for all to authenticated
  using ((select public.has_permission('ads.manage')) or exists (select 1 from public.ad_campaigns c where c.id = campaign_id and public.is_account_member(c.account_id) and c.status in ('draft','pending_approval','rejected')))
  with check ((select public.has_permission('ads.manage')) or exists (select 1 from public.ad_campaigns c where c.id = campaign_id and public.is_account_member(c.account_id) and c.status in ('draft','pending_approval','rejected')));
create policy "stats read" on public.ad_stats_daily for select to authenticated
  using ((select public.has_permission('ads.manage')) or (select public.has_permission('finance.view'))
         or exists (select 1 from public.ad_creatives cr join public.ad_campaigns c on c.id = cr.campaign_id where cr.id = creative_id and public.is_account_member(c.account_id)));

-- Finance: finance.view reads, finance.manage writes; clients read their own non-draft documents
create policy "invoices read" on public.invoices for select to authenticated
  using ((select public.has_permission('finance.view')) or (select public.has_permission('finance.manage')) or (select public.has_permission('crm.manage'))
         or (status <> 'draft' and public.is_account_member(account_id)));
create policy "invoices write" on public.invoices for insert to authenticated with check ((select public.has_permission('finance.manage')));
create policy "invoices update" on public.invoices for update to authenticated
  using ((select public.has_permission('finance.manage'))) with check ((select public.has_permission('finance.manage')));
create policy "items read" on public.invoice_items for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id));
create policy "items write" on public.invoice_items for all to authenticated
  using ((select public.has_permission('finance.manage'))) with check ((select public.has_permission('finance.manage')));
create policy "payments in read" on public.payments_received for select to authenticated
  using ((select public.has_permission('finance.view')) or (select public.has_permission('finance.manage'))
         or exists (select 1 from public.invoices i where i.id = invoice_id and public.is_account_member(i.account_id)));
create policy "payments in insert" on public.payments_received for insert to authenticated
  with check ((select public.has_permission('finance.manage'))
              or exists (select 1 from public.invoices i where i.id = invoice_id and public.is_account_member(i.account_id)));
create policy "payments in update" on public.payments_received for update to authenticated
  using ((select public.has_permission('finance.manage'))) with check ((select public.has_permission('finance.manage')));
create policy "expenses read" on public.expenses for select to authenticated
  using ((select public.has_permission('finance.view')) or (select public.has_permission('finance.manage')));
create policy "expenses write" on public.expenses for all to authenticated
  using ((select public.has_permission('finance.manage'))) with check ((select public.has_permission('finance.manage')));

create policy "tickets read" on public.support_tickets for select to authenticated
  using ((select public.has_permission('crm.manage')) or public.is_account_member(account_id));
create policy "tickets create" on public.support_tickets for insert to authenticated
  with check ((select public.has_permission('crm.manage')) or public.is_account_member(account_id));
create policy "tickets update" on public.support_tickets for update to authenticated
  using ((select public.has_permission('crm.manage'))) with check ((select public.has_permission('crm.manage')));
create policy "ticket messages read" on public.ticket_messages for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id and ((select public.has_permission('crm.manage')) or public.is_account_member(t.account_id))));
create policy "ticket messages write" on public.ticket_messages for insert to authenticated
  with check (created_by = (select auth.uid()) and exists (select 1 from public.support_tickets t where t.id = ticket_id
              and ((select public.has_permission('crm.manage')) or public.is_account_member(t.account_id))));

-- The ad desk edits the rate card; finance edits the billing identity (other settings stay admin-only)
create policy "settings rate card" on public.site_settings for update to authenticated
  using (key = 'ad_rate_card' and (select public.has_permission('ads.manage'))) with check (key = 'ad_rate_card' and (select public.has_permission('ads.manage')));
create policy "settings billing" on public.site_settings for update to authenticated
  using (key = 'billing' and (select public.has_permission('finance.manage'))) with check (key = 'billing' and (select public.has_permission('finance.manage')));

revoke all on public.crm_accounts, public.account_users, public.crm_contacts, public.crm_leads, public.crm_activities,
  public.ad_campaigns, public.ad_creatives, public.ad_stats_daily, public.doc_sequences, public.invoices, public.invoice_items,
  public.payments_received, public.expenses, public.support_tickets, public.ticket_messages from anon;
revoke insert, update, delete on public.ad_stats_daily, public.doc_sequences from authenticated;

revoke execute on function public.register_advertiser(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.register_advertiser(text, text, text, text, text, text, text) to authenticated;
revoke execute on function public.convert_invoice(uuid, text) from public, anon;
grant execute on function public.convert_invoice(uuid, text) to authenticated;
revoke execute on function public.finance_monthly(int) from public, anon;
grant execute on function public.finance_monthly(int) to authenticated;
grant execute on function public.serve_ads(text, text, uuid, uuid, text, int) to anon, authenticated;
grant execute on function public.record_ad_impressions(uuid[]) to anon, authenticated;
grant execute on function public.ad_click(uuid) to anon, authenticated;
grant execute on function public.is_account_member(uuid) to authenticated;
