-- =====================================================================
-- SLASH Phase 4: reporter network
-- reporter applications + identity verification, digital ID cards with
-- public verification, reporter payments (fees + reimbursements),
-- news tip assignment / conversion.
-- No location tracking: coverage area is declared, never monitored.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------
insert into public.permissions(code, module, name, description, sort_order) values
  ('reporters.manage', 'Reporters', 'Verify reporters', 'Review applications; issue, renew and revoke ID cards', 45),
  ('payments.manage',  'Business',  'Manage reporter payments', 'Approve or reject claims and record payouts', 83)
on conflict (code) do nothing;

insert into public.role_permissions(role_code, permission_code) values
  ('super_admin', 'reporters.manage'), ('super_admin', 'payments.manage'),
  ('editor_in_chief', 'reporters.manage'), ('editor_in_chief', 'payments.manage'),
  ('managing_editor', 'reporters.manage'),
  ('finance_manager', 'payments.manage')
on conflict do nothing;

-- Field roles a verification desk may grant (never editors or admins)
create or replace function public.is_field_role(p_role text)
returns boolean language sql immutable set search_path = '' as $$
  select p_role in ('reporter','stringer','photojournalist','video_journalist','contributor')
$$;

-- Tell everyone holding a permission (e.g. the verification desk)
create or replace function public.notify_holders(p_perm text, p_type text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select distinct p.id from public.profiles p
           join public.role_permissions rp on rp.role_code = p.role and rp.permission_code = p_perm
           where p.is_active loop
    perform public.notify(r.id, p_type, p_title, p_body, p_link);
  end loop;
end $$;
revoke execute on function public.notify_holders(text, text, text, text, text) from public, anon, authenticated;

-- Reporter codes: SLASH-0001, SLASH-0002 …
create sequence if not exists public.reporter_code_seq;
do $$
declare v int;
begin
  select max(substring(reporter_code from '^SLASH-([0-9]+)$')::int) into v from public.profiles;
  if v is null then perform setval('public.reporter_code_seq', 1, false);
  else perform setval('public.reporter_code_seq', v, true); end if;
end $$;

-- ---------------------------------------------------------------------
-- Applications
-- ---------------------------------------------------------------------
create table public.reporter_applications (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null unique default auth.uid() references public.profiles(id) on delete cascade,
  status                 text not null default 'draft' check (status in ('draft','submitted','needs_info','approved','rejected','withdrawn')),
  full_name              text check (length(full_name) between 2 and 120),
  phone                  text check (phone ~ '^\+?[0-9][0-9 -]{7,15}$'),
  address                text check (length(address) <= 500),
  district_id            uuid references public.geographic_locations(id),
  coverage_ids           uuid[] not null default '{}' check (cardinality(coverage_ids) <= 20),
  languages              text[] not null default '{}',
  requested_role         text not null default 'reporter' check (public.is_field_role(requested_role)),
  experience             text check (length(experience) <= 4000),
  portfolio_urls         text[] not null default '{}' check (cardinality(portfolio_urls) <= 10),
  id_type                text check (id_type in ('aadhaar','voter_id','pan','driving_licence','passport','other')),
  id_last4               text check (id_last4 ~ '^[0-9A-Za-z]{4}$'),
  is_adult               boolean not null default false,
  agreement_version      text,
  agreement_accepted_at  timestamptz,
  submitted_at           timestamptz,
  reviewed_by            uuid references public.profiles(id) on delete set null,
  reviewed_at            timestamptz,
  review_note            text check (length(review_note) <= 2000),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
comment on column public.reporter_applications.id_last4 is 'Only the last 4 characters of the ID number are stored; the document itself stays in the private reporter-docs bucket.';
create index reporter_applications_status_idx on public.reporter_applications(status, submitted_at desc);

create table public.reporter_documents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind          text not null check (kind in ('id_front','id_back','photo','address_proof','portfolio','receipt','other')),
  storage_path  text not null unique,
  mime          text,
  size_bytes    bigint check (size_bytes between 1 and 10485760),
  created_at    timestamptz not null default now(),
  check (storage_path like user_id::text || '/%')
);
create index reporter_documents_user_idx on public.reporter_documents(user_id, kind);

create or replace function public.applications_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if not public.is_client_request() then return new; end if;
  if tg_op = 'INSERT' then
    if new.user_id is distinct from auth.uid() then raise exception 'You can only apply for yourself'; end if;
    if new.status not in ('draft','submitted') then raise exception 'A new application starts as a draft'; end if;
    if new.reviewed_by is not null or new.reviewed_at is not null or new.review_note is not null then
      raise exception 'Review fields are set by the verification desk';
    end if;
  else
    if new.user_id <> old.user_id then raise exception 'Applicant cannot change'; end if;
    if (new.reviewed_by, new.reviewed_at, new.review_note) is distinct from (old.reviewed_by, old.reviewed_at, old.review_note) then
      raise exception 'Review fields are set by the verification desk';
    end if;
    if old.status in ('approved','rejected','withdrawn') then
      raise exception 'This application is closed (%)', old.status;
    end if;
    if old.status = 'submitted' and new.status <> 'withdrawn' then
      raise exception 'Your application is with the verification desk; wait for their reply or withdraw it';
    end if;
    if new.status not in ('draft','submitted','needs_info','withdrawn') or (new.status = 'needs_info' and old.status <> 'needs_info') then
      raise exception 'Only the verification desk can set status %', new.status;
    end if;
  end if;
  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
    if new.full_name is null or new.phone is null or new.district_id is null or cardinality(new.languages) = 0
       or new.id_type is null or new.id_last4 is null then
      raise exception 'Fill in name, phone, district, languages and ID details before submitting';
    end if;
    if not new.is_adult then raise exception 'Reporters must be 18 or older'; end if;
    if new.agreement_accepted_at is null then raise exception 'Accept the reporter agreement before submitting'; end if;
    if not exists (select 1 from public.reporter_documents d where d.user_id = new.user_id and d.kind = 'id_front')
       or not exists (select 1 from public.reporter_documents d where d.user_id = new.user_id and d.kind = 'photo') then
      raise exception 'Upload your ID document and a photo before submitting';
    end if;
    new.submitted_at := now();
  end if;
  return new;
end $$;
create trigger applications_guard before insert or update on public.reporter_applications
  for each row execute function public.applications_guard();
revoke execute on function public.applications_guard() from public, anon, authenticated;

create or replace function public.applications_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
    perform public.notify_holders('reporters.manage', 'reporter.application', 'New reporter application',
      coalesce(new.full_name, 'Applicant') || ' wants to join as ' || new.requested_role, '/newsroom/reporters/' || new.id);
  end if;
  return new;
end $$;
create trigger applications_notify after insert or update on public.reporter_applications
  for each row execute function public.applications_notify();
revoke execute on function public.applications_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Digital ID cards
-- ---------------------------------------------------------------------
create table public.reporter_id_cards (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles(id) on delete cascade,
  card_number           text not null unique,
  verify_token          text not null unique default replace(gen_random_uuid()::text, '-', ''),
  role_code             text not null references public.roles(code),
  full_name             text not null,
  photo_url             text check (photo_url is null or photo_url ~ '^https://'),
  district_id           uuid references public.geographic_locations(id),
  languages             text[] not null default '{}',
  issued_at             timestamptz not null default now(),
  expires_at            timestamptz not null,
  status                text not null default 'active' check (status in ('active','revoked')),
  revoked_reason        text check (length(revoked_reason) <= 500),
  revoked_at            timestamptz,
  renewal_requested_at  timestamptz,
  issued_by             uuid references public.profiles(id) on delete set null,
  check (expires_at > issued_at)
);
create unique index reporter_id_cards_one_active on public.reporter_id_cards(user_id) where status = 'active';
create index reporter_id_cards_expiry_idx on public.reporter_id_cards(expires_at) where status = 'active';

-- Decide an application (the only way a desk changes its status)
create or replace function public.review_reporter_application(
  p_app uuid, p_decision text, p_note text default null, p_role text default null,
  p_months int default 12, p_photo_url text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_app public.reporter_applications; v_profile public.profiles; v_code text; v_card uuid;
begin
  if not public.has_permission('reporters.manage') then raise exception 'Only the verification desk can review applications'; end if;
  select * into v_app from public.reporter_applications where id = p_app for update;
  if v_app.id is null then raise exception 'Application not found'; end if;
  if v_app.user_id = auth.uid() then raise exception 'You cannot review your own application'; end if;
  if v_app.status <> 'submitted' then raise exception 'Only submitted applications can be reviewed (this one is %)', v_app.status; end if;
  if p_decision not in ('approve','reject','needs_info') then raise exception 'Unknown decision'; end if;
  if p_decision <> 'approve' and coalesce(trim(p_note), '') = '' then raise exception 'Tell the applicant why'; end if;

  if p_decision = 'approve' then
    p_role := coalesce(p_role, v_app.requested_role);
    if not public.is_field_role(p_role) then raise exception 'The desk can only grant field roles'; end if;
    if p_months not between 1 and 24 then raise exception 'Cards are valid for 1 to 24 months'; end if;
    select * into v_profile from public.profiles where id = v_app.user_id;
    if v_profile.role not in ('reader') and not public.is_field_role(v_profile.role) then
      raise exception 'This person already has a staff role; change it from Users instead';
    end if;
    v_code := coalesce(v_profile.reporter_code, 'SLASH-' || lpad(nextval('public.reporter_code_seq')::text, 4, '0'));
    update public.profiles set role = p_role, reporter_code = v_code, is_active = true,
           languages = v_app.languages,
           district_ids = array(select distinct x from unnest(array[v_app.district_id] || v_app.coverage_ids) x where x is not null),
           full_name = coalesce(v_app.full_name, full_name), display_name = coalesce(display_name, v_app.full_name),
           phone = coalesce(v_app.phone, phone)
     where id = v_app.user_id;
    update public.reporter_id_cards set status = 'revoked', revoked_reason = 'Replaced by a new card', revoked_at = now()
     where user_id = v_app.user_id and status = 'active';
    insert into public.reporter_id_cards(user_id, card_number, role_code, full_name, photo_url, district_id, languages, expires_at, issued_by)
    values (v_app.user_id, v_code || '-' || to_char(now(), 'YYMM'), p_role, v_app.full_name, p_photo_url,
            v_app.district_id, v_app.languages, now() + make_interval(months => p_months), auth.uid())
    returning id into v_card;
  end if;

  update public.reporter_applications
     set status = case p_decision when 'approve' then 'approved' when 'reject' then 'rejected' else 'needs_info' end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(trim(p_note), '')
   where id = p_app;
  perform public.notify(v_app.user_id, 'reporter.decision',
    case p_decision when 'approve' then 'Welcome to SLASH — your reporter ID ' || v_code || ' is ready'
                    when 'reject' then 'Your reporter application was not approved'
                    else 'The verification desk needs more information' end,
    nullif(trim(p_note), ''), case p_decision when 'approve' then '/newsroom/id-card' else '/newsroom/apply' end);
  perform public.write_audit('reporter.' || p_decision, 'reporter_application', p_app::text,
    jsonb_build_object('user', v_app.user_id, 'role', p_role, 'card', v_card));
  return v_card;
end $$;

create or replace function public.renew_reporter_card(p_card uuid, p_months int default 12)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_card public.reporter_id_cards; v_new timestamptz;
begin
  if not public.has_permission('reporters.manage') then raise exception 'Only the verification desk can renew cards'; end if;
  if p_months not between 1 and 24 then raise exception 'Renew for 1 to 24 months'; end if;
  select * into v_card from public.reporter_id_cards where id = p_card for update;
  if v_card.id is null or v_card.status <> 'active' then raise exception 'Only active cards can be renewed'; end if;
  if v_card.user_id = auth.uid() then raise exception 'You cannot renew your own card'; end if;
  v_new := greatest(v_card.expires_at, now()) + make_interval(months => p_months);
  update public.reporter_id_cards set expires_at = v_new, renewal_requested_at = null where id = p_card;
  perform public.notify(v_card.user_id, 'reporter.card', 'Your SLASH ID card is renewed',
    'Valid until ' || to_char(v_new at time zone 'Asia/Kolkata', 'DD Mon YYYY'), '/newsroom/id-card');
  perform public.write_audit('reporter.card_renewed', 'reporter_id_card', p_card::text, jsonb_build_object('expires_at', v_new));
  return v_new;
end $$;

create or replace function public.revoke_reporter_card(p_card uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_card public.reporter_id_cards;
begin
  if not public.has_permission('reporters.manage') then raise exception 'Only the verification desk can revoke cards'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Give a reason'; end if;
  select * into v_card from public.reporter_id_cards where id = p_card for update;
  if v_card.id is null or v_card.status <> 'active' then raise exception 'Card is not active'; end if;
  update public.reporter_id_cards set status = 'revoked', revoked_reason = trim(p_reason), revoked_at = now() where id = p_card;
  perform public.notify(v_card.user_id, 'reporter.card', 'Your SLASH ID card was revoked', trim(p_reason), '/newsroom/id-card');
  perform public.write_audit('reporter.card_revoked', 'reporter_id_card', p_card::text, jsonb_build_object('reason', trim(p_reason)));
end $$;

create or replace function public.request_card_renewal()
returns void language plpgsql security definer set search_path = '' as $$
declare v_card public.reporter_id_cards;
begin
  select * into v_card from public.reporter_id_cards where user_id = auth.uid() and status = 'active' for update;
  if v_card.id is null then raise exception 'You have no active ID card'; end if;
  if v_card.renewal_requested_at is not null then return; end if;
  update public.reporter_id_cards set renewal_requested_at = now() where id = v_card.id;
  perform public.notify_holders('reporters.manage', 'reporter.renewal', 'ID card renewal requested',
    v_card.full_name || ' · ' || v_card.card_number, '/newsroom/reporters?tab=cards');
end $$;

-- Public verification (QR code on the card). Only what a card already shows.
create or replace function public.verify_reporter(p_token text)
returns table (card_number text, full_name text, role_name text, district jsonb, languages text[],
               photo_url text, issued_at timestamptz, expires_at timestamptz, state text)
language sql stable security definer set search_path = '' as $$
  select c.card_number, c.full_name, r.name, g.names, c.languages, c.photo_url, c.issued_at, c.expires_at,
         case when c.status = 'revoked' then 'revoked'
              when not p.is_active then 'suspended'
              when c.expires_at < now() then 'expired'
              else 'valid' end
    from public.reporter_id_cards c
    join public.roles r on r.code = c.role_code
    join public.profiles p on p.id = c.user_id
    left join public.geographic_locations g on g.id = c.district_id
   where length(p_token) = 32 and c.verify_token = lower(p_token)
$$;

-- ---------------------------------------------------------------------
-- Reporter payments: story fees, reimbursements, bonuses
-- ---------------------------------------------------------------------
create table public.reporter_payments (
  id                uuid primary key default gen_random_uuid(),
  reporter_id       uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  kind              text not null default 'reimbursement' check (kind in ('story_fee','reimbursement','bonus','other')),
  article_id        uuid references public.articles(id) on delete set null,
  assignment_id     uuid references public.editorial_assignments(id) on delete set null,
  amount            numeric(10,2) not null check (amount > 0 and amount <= 200000),
  description       text not null check (length(description) between 3 and 1000),
  receipt_path      text,
  status            text not null default 'requested' check (status in ('requested','approved','rejected','paid','cancelled')),
  review_note       text check (length(review_note) <= 1000),
  reviewed_by       uuid references public.profiles(id) on delete set null,
  reviewed_at       timestamptz,
  payment_method    text check (payment_method in ('upi','bank_transfer','cash','cheque','other')),
  payment_reference text check (length(payment_reference) <= 120),
  paid_at           timestamptz,
  created_by        uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (receipt_path is null or receipt_path like reporter_id::text || '/%')
);
create index reporter_payments_reporter_idx on public.reporter_payments(reporter_id, created_at desc);
create index reporter_payments_status_idx on public.reporter_payments(status, created_at desc);

create or replace function public.payments_guard()
returns trigger language plpgsql set search_path = '' as $$
declare v_mgr boolean;
begin
  new.updated_at := now();
  if not public.is_client_request() then return new; end if;
  v_mgr := public.has_permission('payments.manage');
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    if not v_mgr then
      if new.reporter_id is distinct from auth.uid() or not public.has_permission('articles.create') then
        raise exception 'You can only claim payments for yourself';
      end if;
      if new.status <> 'requested' or new.kind = 'bonus' then raise exception 'New claims start as requested'; end if;
    else
      if new.status not in ('requested','approved') then raise exception 'Record a payment as requested or approved first'; end if;
      if new.reporter_id = auth.uid() and new.status <> 'requested' then raise exception 'You cannot approve a payment to yourself'; end if;
      if new.status = 'approved' then new.reviewed_by := auth.uid(); new.reviewed_at := now(); end if;
    end if;
    if new.status = 'requested' then
      new.reviewed_by := null; new.reviewed_at := null; new.paid_at := null; new.payment_reference := null; new.payment_method := null;
    end if;
    return new;
  end if;

  if (new.reporter_id, new.created_by, new.created_at) is distinct from (old.reporter_id, old.created_by, old.created_at) then
    raise exception 'Claimant cannot change';
  end if;
  if old.status in ('paid','rejected','cancelled') then raise exception 'This payment is closed (%)', old.status; end if;

  if not v_mgr or (old.reporter_id = auth.uid() and new.status not in ('requested','cancelled')) then
    if old.reporter_id <> auth.uid() then raise exception 'Not your claim'; end if;
    if old.status <> 'requested' then raise exception 'Approved claims can no longer be changed'; end if;
    if new.status not in ('requested','cancelled') then raise exception 'You cannot approve your own claim'; end if;
    if (new.review_note, new.reviewed_by, new.reviewed_at, new.payment_method, new.payment_reference, new.paid_at)
       is distinct from (old.review_note, old.reviewed_by, old.reviewed_at, old.payment_method, old.payment_reference, old.paid_at) then
      raise exception 'Review fields are set by finance';
    end if;
    return new;
  end if;

  -- finance / payments desk
  if new.status <> old.status then
    if not ((old.status = 'requested' and new.status in ('approved','rejected'))
         or (old.status = 'approved' and new.status in ('paid','rejected'))) then
      raise exception 'Cannot move a payment from % to %', old.status, new.status;
    end if;
    if new.status = 'rejected' and coalesce(trim(new.review_note), '') = '' then raise exception 'Give a reason for rejecting'; end if;
    if new.status in ('approved','rejected') then new.reviewed_by := auth.uid(); new.reviewed_at := now(); end if;
    if new.status = 'paid' then
      if new.payment_method is null or coalesce(trim(new.payment_reference), '') = '' then
        raise exception 'Record the payment method and transaction reference';
      end if;
      new.paid_at := now();
    end if;
  end if;
  if old.status = 'approved' and new.amount <> old.amount then raise exception 'Reject and re-approve to change an approved amount'; end if;
  return new;
end $$;
create trigger payments_guard before insert or update on public.reporter_payments
  for each row execute function public.payments_guard();
revoke execute on function public.payments_guard() from public, anon, authenticated;

create or replace function public.payments_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'requested' then
    perform public.notify_holders('payments.manage', 'payment.request', 'New payment claim: ₹' || new.amount,
      left(new.description, 140), '/newsroom/payments?status=requested');
  elsif tg_op = 'INSERT' or new.status is distinct from old.status then
    perform public.notify(new.reporter_id, 'payment.status', 'Payment ' || new.status || ': ₹' || new.amount,
      coalesce(new.review_note, left(new.description, 140)), '/newsroom/payments');
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('approved','rejected','paid') then
    perform public.write_audit('payment.' || new.status, 'reporter_payment', new.id::text,
      jsonb_build_object('amount', new.amount, 'reporter', new.reporter_id, 'reference', new.payment_reference));
  end if;
  return new;
end $$;
create trigger payments_notify after insert or update on public.reporter_payments
  for each row execute function public.payments_notify();
revoke execute on function public.payments_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- News tips: types, assignment and conversion
-- ---------------------------------------------------------------------
alter table public.news_tips
  add column if not exists tip_type text not null default 'news' check (tip_type in ('news','civic_issue','investigation','correction','other')),
  add column if not exists priority text not null default 'normal' check (priority in ('normal','high','urgent')),
  add column if not exists assignment_id uuid references public.editorial_assignments(id) on delete set null,
  add column if not exists article_id uuid references public.articles(id) on delete set null;

create or replace function public.submit_tip(
  p_title text, p_details text, p_type text default 'news', p_name text default null, p_contact text default null,
  p_is_confidential boolean default false, p_language text default null, p_district uuid default null, p_location text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_ref text;
begin
  insert into public.news_tips(title, details, tip_type, name, contact, is_confidential, language_code, district_id, location_text)
  values (trim(p_title), trim(p_details), coalesce(p_type, 'news'), nullif(trim(p_name), ''), nullif(trim(p_contact), ''),
          coalesce(p_is_confidential, false), p_language, p_district, nullif(trim(p_location), ''))
  returning reference_code into v_ref;
  return v_ref;
end $$;

create or replace function public.tips_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to then
    perform public.notify(new.assigned_to, 'tip.assigned', 'A news tip was assigned to you', new.title, '/newsroom/tips?view=mine');
  end if;
  return new;
end $$;
create trigger tips_notify after update on public.news_tips
  for each row execute function public.tips_notify();
revoke execute on function public.tips_notify() from public, anon, authenticated;

-- Turn a tip into an assignment. Confidential contact details are never copied.
create or replace function public.tip_to_assignment(p_tip uuid, p_assignee uuid, p_deadline timestamptz default null, p_priority text default 'normal')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_tip public.news_tips; v_id uuid;
begin
  if not public.has_permission('tips.manage') or not public.has_permission('articles.review') then
    raise exception 'Only editors who manage tips can create assignments from them';
  end if;
  select * into v_tip from public.news_tips where id = p_tip for update;
  if v_tip.id is null then raise exception 'Tip not found'; end if;
  if v_tip.assignment_id is not null then raise exception 'This tip already has an assignment'; end if;
  if not exists (select 1 from public.profiles where id = p_assignee and is_active) then raise exception 'Choose an active staff member'; end if;
  insert into public.editorial_assignments(title, brief, language_code, location_id, assigned_to, deadline, priority)
  values (left(v_tip.title, 200),
          left(v_tip.details || E'\n\n— From reader tip ' || v_tip.reference_code
            || coalesce(E'\nPlace: ' || v_tip.location_text, '')
            || case when v_tip.is_confidential then E'\nCONFIDENTIAL source: contact the tips desk, do not reveal identity.'
                    else coalesce(E'\nContact: ' || concat_ws(' · ', v_tip.name, v_tip.contact), '') end, 4000),
          v_tip.language_code, v_tip.district_id, p_assignee, p_deadline, coalesce(p_priority, 'normal'))
  returning id into v_id;
  update public.news_tips set status = 'converted', assignment_id = v_id, assigned_to = p_assignee, updated_at = now() where id = p_tip;
  return v_id;
end $$;

-- What a staff member sees of tips assigned to them (no confidential contact)
create or replace function public.my_assigned_tips()
returns table (id uuid, reference_code text, title text, details text, tip_type text, status text, location_text text,
               district jsonb, language_code text, is_confidential boolean, contact text, assignment_id uuid, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.reference_code, t.title, t.details, t.tip_type, t.status, t.location_text, g.names, t.language_code,
         t.is_confidential, case when t.is_confidential then null else concat_ws(' · ', t.name, t.contact) end,
         t.assignment_id, t.created_at
    from public.news_tips t left join public.geographic_locations g on g.id = t.district_id
   where t.assigned_to = auth.uid() and public.is_newsroom()
   order by t.created_at desc limit 100
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.reporter_applications enable row level security;
alter table public.reporter_documents enable row level security;
alter table public.reporter_id_cards enable row level security;
alter table public.reporter_payments enable row level security;

create policy "applications read" on public.reporter_applications for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('reporters.manage')));
create policy "applications create" on public.reporter_applications for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "applications update own" on public.reporter_applications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "documents read" on public.reporter_documents for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('reporters.manage'))
         or (kind = 'receipt' and ((select public.has_permission('payments.manage')) or (select public.has_permission('finance.view')))));
create policy "documents add" on public.reporter_documents for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "documents remove" on public.reporter_documents for delete to authenticated
  using (user_id = (select auth.uid()) and not exists (
    select 1 from public.reporter_applications a where a.user_id = (select auth.uid()) and a.status in ('submitted','approved')));

create policy "cards read" on public.reporter_id_cards for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('reporters.manage')));

create policy "payments read" on public.reporter_payments for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.has_permission('payments.manage')) or (select public.has_permission('finance.view')));
create policy "payments create" on public.reporter_payments for insert to authenticated
  with check (reporter_id = (select auth.uid()) or (select public.has_permission('payments.manage')));
create policy "payments update" on public.reporter_payments for update to authenticated
  using (reporter_id = (select auth.uid()) or (select public.has_permission('payments.manage')))
  with check (reporter_id = (select auth.uid()) or (select public.has_permission('payments.manage')));

revoke all on public.reporter_applications, public.reporter_documents, public.reporter_id_cards, public.reporter_payments from anon;
revoke insert, update, delete on public.reporter_id_cards from authenticated;
revoke execute on function public.review_reporter_application(uuid, text, text, text, int, text) from public, anon;
revoke execute on function public.renew_reporter_card(uuid, int) from public, anon;
revoke execute on function public.revoke_reporter_card(uuid, text) from public, anon;
revoke execute on function public.request_card_renewal() from public, anon;
revoke execute on function public.tip_to_assignment(uuid, uuid, timestamptz, text) from public, anon;
revoke execute on function public.my_assigned_tips() from public, anon;
grant execute on function public.review_reporter_application(uuid, text, text, text, int, text) to authenticated;
grant execute on function public.renew_reporter_card(uuid, int) to authenticated;
grant execute on function public.revoke_reporter_card(uuid, text) to authenticated;
grant execute on function public.request_card_renewal() to authenticated;
grant execute on function public.tip_to_assignment(uuid, uuid, timestamptz, text) to authenticated;
grant execute on function public.my_assigned_tips() to authenticated;
revoke execute on function public.submit_tip(text, text, text, text, text, boolean, text, uuid, text) from public;
grant execute on function public.submit_tip(text, text, text, text, text, boolean, text, uuid, text) to anon, authenticated;
grant execute on function public.verify_reporter(text) to anon, authenticated;
revoke usage on sequence public.reporter_code_seq from anon, authenticated;
