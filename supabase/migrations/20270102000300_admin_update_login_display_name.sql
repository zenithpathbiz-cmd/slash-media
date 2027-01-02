-- The newsroom greets people by display name, so an admin's name change updates it too.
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

  update public.profiles set full_name = v_name, display_name = v_name where id = p_id;
end $$;

update public.profiles set display_name = full_name
  where email = 'editor@newsslash.in' and full_name is not null and display_name is distinct from full_name;
