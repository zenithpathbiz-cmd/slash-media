-- SLASH Phase 4 — storage
-- Private bucket for reporter identity documents, photos and payment receipts.
-- Files live under <user-id>/…; only the owner, the verification desk (and finance for receipts) can read them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reporter-docs', 'reporter-docs', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy "reporter docs owner upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'reporter-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "reporter docs read" on storage.objects for select to authenticated
  using (bucket_id = 'reporter-docs' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.has_permission('reporters.manage'))
    or (((select public.has_permission('payments.manage')) or (select public.has_permission('finance.view')))
        and exists (select 1 from public.reporter_documents d where d.storage_path = name and d.kind = 'receipt'))));

create policy "reporter docs owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'reporter-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Field reporting: allow phone video and recorded interviews in the public media bucket (up to 50 MB)
update storage.buckets
   set file_size_limit = 52428800,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif',
                                  'video/mp4','video/webm','video/quicktime',
                                  'audio/webm','audio/ogg','audio/mpeg','audio/mp4','audio/aac','audio/wav']
 where id = 'media';
