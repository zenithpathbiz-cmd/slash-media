-- Site-wide visit counter shown in the footer ("Total Visits"). One visit per browser session,
-- counted by the reader's browser; daily rows keep a history for analytics.
create table if not exists public.site_visits_daily (
  day date primary key,
  visits bigint not null default 0
);
alter table public.site_visits_daily enable row level security;
drop policy if exists site_visits_read on public.site_visits_daily;
create policy site_visits_read on public.site_visits_daily for select using (true);
revoke insert, update, delete on public.site_visits_daily from anon, authenticated;

create or replace function public.site_visit_total()
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(visits), 0)::bigint from public.site_visits_daily
$$;

create or replace function public.record_site_visit()
returns bigint language plpgsql security definer set search_path = '' as $$
begin
  insert into public.site_visits_daily(day, visits) values ((now() at time zone 'Asia/Kolkata')::date, 1)
    on conflict (day) do update set visits = public.site_visits_daily.visits + 1;
  return public.site_visit_total();
end $$;

revoke all on function public.site_visit_total() from public;
revoke all on function public.record_site_visit() from public;
grant execute on function public.site_visit_total() to anon, authenticated;
grant execute on function public.record_site_visit() to anon, authenticated;
