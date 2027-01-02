-- Let an administrator clear a person's authenticator (lost or changed phone). They are signed
-- out everywhere and, if their role needs two-step verification, scan a new QR code at next sign-in.
create or replace function public.admin_reset_mfa(p_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform public.user_admin_check(p_id, null);
  delete from auth.mfa_factors where user_id = p_id;
  get diagnostics n = row_count;
  delete from auth.sessions where user_id = p_id;
  return n;
end $$;
revoke all on function public.admin_reset_mfa(uuid) from public, anon;
grant execute on function public.admin_reset_mfa(uuid) to authenticated;
