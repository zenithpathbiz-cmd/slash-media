-- SLASH Phase 5 — public bucket for ad creatives. Advertisers and the ad desk upload into <user-id>/…
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ads', 'ads', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'])
on conflict (id) do nothing;

create policy "ads upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'ads' and (storage.foldername(name))[1] = (select auth.uid())::text
              and ((select public.has_permission('ads.manage')) or (select public.has_permission('advertiser.portal'))));
create policy "ads delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'ads' and (storage.foldername(name))[1] = (select auth.uid())::text);
