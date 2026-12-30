-- SLASH — public media bucket for article images (Supabase Storage).
-- Files are stored under <user-id>/<file>. Newsroom members upload; admins manage all.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do nothing;

create policy "media newsroom upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (select public.is_newsroom())
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "media owner or admin update" on storage.objects for update to authenticated
  using (bucket_id = 'media' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));

create policy "media owner or admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
