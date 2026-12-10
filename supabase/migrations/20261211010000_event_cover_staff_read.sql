-- Staff could upload an event cover but not remove one through Storage:
-- removing a file reads it first, and the event-covers bucket had no select
-- policy (being public, it serves covers by URL without one). Staff now read
-- their own organization's folder, the same rule as their upload and remove
-- policies. Volunteers still see covers only by their public URL.

create policy "event covers: staff read own org"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'event-covers'
    and (select private.is_staff())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );
