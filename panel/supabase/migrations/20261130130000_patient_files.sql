-- Documents in a patient's file (the consent form, reports she receives): Supabase Storage, one private bucket.
-- Each object lives at <owner>/<patient id>/<uuid>-<safe name> (panel/src/store/files.ts), and an account reaches only the
-- objects under its own <owner>/ folder, for every operation; nothing is public and downloads go through signed URLs of
-- 60 seconds. Deleting a patient removes their folder (the store's files op); archiving keeps it.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'patient-files',
  'patient-files',
  false,
  -- 10 MB: a scanned consent or a phone photo fits; Supabase Free stores 1 GB in all.
  10485760,
  -- PDF and the photo formats phones take (HEIC is what an iPhone's camera writes; HEIF the same format's other name).
  array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp']
)
on conflict (id) do update
set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The first segment of an object's path is its owner: storage.foldername('<owner>/<patient>/<file>') is {owner, patient}.
create policy patient_files_select on storage.objects for select to authenticated
  using (bucket_id = 'patient-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy patient_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'patient-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy patient_files_update on storage.objects for update to authenticated
  using (bucket_id = 'patient-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'patient-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy patient_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'patient-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
