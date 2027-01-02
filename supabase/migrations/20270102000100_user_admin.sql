-- User administration from the newsroom: create, edit login details and delete staff accounts.
-- Runs as SECURITY DEFINER so no service-role key is ever needed in the app. Every function
-- re-checks users.manage (which also requires two-step verification for privileged roles).

-- 1) Keep profiles.email in step with the sign-in email -----------------------------------
create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.sync_profile_email();

update public.profiles p set email = u.email
  from auth.users u where u.id = p.id and p.email is distinct from u.email;

-- 2) Shared checks ------------------------------------------------------------------------
create or replace function public.user_admin_check(p_target uuid, p_new_role text)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_target_role text;
begin
  if not public.has_permission('users.manage') then
    raise exception 'Only an administrator can manage users';
  end if;
  if p_target is not null then
    select role into v_target_role from public.profiles where id = p_target;
    if v_target_role is null then raise exception 'User not found'; end if;
    if v_target_role = 'super_admin' and public.app_role() <> 'super_admin' then
      raise exception 'Only a Super Admin can change a Super Admin account';
    end if;
  end if;
  if p_new_role = 'super_admin' and public.app_role() <> 'super_admin' then
    raise exception 'Only a Super Admin can create a Super Admin';
  end if;
end $$;

create or replace function public.user_admin_valid_email(p_email text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := lower(btrim(coalesce(p_email, '')));
begin
  if v !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'Enter a valid email address'; end if;
  return v;
end $$;

create or replace function public.user_admin_valid_password(p_password text)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if length(coalesce(p_password, '')) < 10 then
    raise exception 'Password must be at least 10 characters';
  end if;
end $$;

-- 3) Create -------------------------------------------------------------------------------
create or replace function public.admin_create_user(
  p_email text, p_password text, p_full_name text, p_role text,
  p_languages text[] default '{}', p_reporter_code text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_email text; v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
begin
  perform public.user_admin_check(null, p_role);
  v_email := public.user_admin_valid_email(p_email);
  perform public.user_admin_valid_password(p_password);
  if v_name is null then raise exception 'Enter the person''s name'; end if;
  if not exists (select 1 from public.roles where code = p_role) then raise exception 'Unknown role'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'An account with this email already exists';
  end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', v_name), now(), now(),
    '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email',
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), null, now(), now());

  -- handle_new_user() has created the profile; now give access.
  update public.profiles set role = p_role, is_active = true,
    languages = coalesce(p_languages, '{}'),
    reporter_code = nullif(btrim(coalesce(p_reporter_code, '')), ''),
    full_name = v_name, display_name = coalesce(display_name, v_name)
  where id = v_id;
  return v_id;
end $$;

-- 4) Edit name, email, password ----------------------------------------------------------
create or replace function public.admin_update_login(
  p_id uuid, p_full_name text, p_email text, p_password text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_email text; v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
begin
  perform public.user_admin_check(p_id, null);
  v_email := public.user_admin_valid_email(p_email);
  if exists (select 1 from auth.users where lower(email) = v_email and id <> p_id) then
    raise exception 'Another account already uses this email';
  end if;
  if v_name is null then raise exception 'Enter the person''s name'; end if;

  update auth.users set email = v_email, updated_at = now(),
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_name)
  where id = p_id and email is distinct from v_email;
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', v_email), updated_at = now()
    where user_id = p_id and provider = 'email';

  if nullif(p_password, '') is not null then
    perform public.user_admin_valid_password(p_password);
    update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
      where id = p_id;
    delete from auth.sessions where user_id = p_id;   -- sign them out everywhere
  end if;

  update public.profiles set full_name = v_name where id = p_id;
end $$;

-- 5) Delete -------------------------------------------------------------------------------
-- A person who has published stories or handled money is kept for the record: their account is
-- deactivated and blocked from signing in instead of being removed.
create or replace function public.admin_delete_user(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
  perform public.user_admin_check(p_id, null);
  if p_id = auth.uid() then raise exception 'You cannot delete your own account'; end if;
  begin
    delete from auth.users where id = p_id;
    return 'deleted';
  exception when foreign_key_violation then
    update public.profiles set is_active = false where id = p_id;
    update auth.users set banned_until = '2999-12-31' where id = p_id;
    delete from auth.sessions where user_id = p_id;
    return 'deactivated';
  end;
end $$;

-- Re-activating a blocked account lifts the sign-in block.
create or replace function public.admin_set_active(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.user_admin_check(p_id, null);
  if p_id = auth.uid() then raise exception 'You cannot deactivate yourself'; end if;
  update public.profiles set is_active = p_active where id = p_id;
  update auth.users set banned_until = case when p_active then null else '2999-12-31'::timestamptz end where id = p_id;
  if not p_active then delete from auth.sessions where user_id = p_id; end if;
end $$;

revoke all on function public.sync_profile_email() from public, anon, authenticated;
revoke all on function public.user_admin_check(uuid, text) from public, anon;
revoke all on function public.admin_create_user(text, text, text, text, text[], text) from public, anon;
revoke all on function public.admin_update_login(uuid, text, text, text) from public, anon;
revoke all on function public.admin_delete_user(uuid) from public, anon;
revoke all on function public.admin_set_active(uuid, boolean) from public, anon;
grant execute on function public.admin_create_user(text, text, text, text, text[], text) to authenticated;
grant execute on function public.admin_update_login(uuid, text, text, text) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
grant execute on function public.admin_set_active(uuid, boolean) to authenticated;
