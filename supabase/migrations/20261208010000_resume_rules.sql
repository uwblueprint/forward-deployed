-- A resume belongs to the application it was submitted with. Until now the
-- volunteer could overwrite or delete the file at any time, so staff could be
-- shown something other than what was submitted, and a reapplication replaced
-- the resume on the earlier application.

-- PDFs only, 5 MB at most. The form already asks for a PDF.
update storage.buckets
set file_size_limit = 5242880, allowed_mime_types = array['application/pdf']
where id = 'resumes';

-- The resume named on an application is a file directly inside the
-- applicant's own folder, never someone else's.
alter table public.applications
  add constraint applications_resume_path_own_folder
  check (resume_path is null or resume_path ~ ('^' || volunteer_id::text || '/[^/]{1,100}$'));

create index applications_resume_path_idx on public.applications (resume_path) where resume_path is not null;

-- Definer: a storage policy asks this about paths, and the answer must not
-- depend on which applications the caller can read.
create function private.resume_is_submitted(path text) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.applications where resume_path = path) $$;

-- Read and upload in your own folder. There is no update policy, so a file
-- can't be overwritten or moved, and one an application names can't be
-- deleted or uploaded after the fact.
drop policy "resumes: volunteer manages own" on storage.objects;

create policy "resumes: volunteer reads own"
  on storage.objects for select to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text);

create policy "resumes: volunteer uploads own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text
    and not private.resume_is_submitted(name)
  );

create policy "resumes: volunteer removes unsubmitted"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text
    and not private.resume_is_submitted(name)
  );

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
