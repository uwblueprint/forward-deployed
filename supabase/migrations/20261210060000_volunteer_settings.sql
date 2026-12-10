-- Volunteer settings (S16): the Settings modal's avatar, the one-line bio
-- asked for on the Impact card, the "Email notifications" tab, and the
-- Account tab's "Delete account".
--
-- Rules chosen where the designs are silent:
--   - the avatar is an image (JPEG, PNG or WebP) of up to 2 MB, shown on
--     public pages like event covers, so its bucket is public to read;
--   - the bio is at most 160 characters; staff can edit it like the rest of
--     the profile;
--   - notification_preferences is a small JSON object the app defines (the
--     design has two switches, email and text). Only the volunteer changes it,
--     like consent: it is their permission to be contacted. The database sends
--     nothing;
--   - only volunteers delete their own account. Admins and managers are
--     refused: an organization must never lose its last admin this way, and
--     staff accounts carry decisions other people rely on.
--
-- Errors: 42501 not allowed, 23514 a value that breaks a rule.

-------------------------------------------------------------------------------
-- Profile columns
-------------------------------------------------------------------------------

alter table public.volunteers
  add column avatar_path text,
  add column bio text,
  add column notification_preferences jsonb not null default '{}',
  -- The avatar is a file directly inside the volunteer's own folder.
  add constraint volunteers_avatar_path_own_folder
    check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[^/]{1,100}$')),
  add constraint volunteers_bio_length check (char_length(bio) <= 160),
  add constraint volunteers_notification_preferences_object
    check (jsonb_typeof(notification_preferences) = 'object' and char_length(notification_preferences::text) <= 2000);

grant insert (avatar_path, bio, notification_preferences), update (avatar_path, bio, notification_preferences)
  on table public.volunteers to authenticated;

-- Staff saving a whole profile back with the same preferences is fine.
create function private.guard_notification_preferences() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (select private.is_trusted_role()) or new.notification_preferences = old.notification_preferences then
    return new;
  end if;
  if old.user_id is distinct from (select auth.uid()) then
    raise exception 'Only the volunteer can change their notification preferences' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_notification_preferences
  before update of notification_preferences on public.volunteers
  for each row execute function private.guard_notification_preferences();

-- Path: avatars/{volunteer_id}/{filename}. The owner adds and removes files
-- in their own folder; no update policy, so nothing is overwritten in place.
-- Removing a file reads it first, so the owner also gets a read policy (the
-- bucket is public anyway).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "avatars: volunteer reads own"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text);

create policy "avatars: volunteer uploads own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text);

create policy "avatars: volunteer removes own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text);

-------------------------------------------------------------------------------
-- Deleting your own account
-------------------------------------------------------------------------------

-- Deletes the caller's account and returns the stored files that were theirs,
-- for the server to remove through the Storage API: SQL can't delete a file's
-- contents, and the volunteer can't remove a file an application,
-- registration or signed waiver names.
--
-- What is removed, in this order:
--   1. every volunteer profile of the user, in any organization, and through
--      their foreign keys: applications (with their admin notes and note
--      threads), registrations (with answers, roles, attendance and hours, so
--      past events' totals drop), the application draft, availability and
--      signed waiver records;
--   2. the membership (the audit log records them leaving);
--   3. the public.users row; where others' rows point at it (reviewed_by,
--      updated_by, issued_by, redeemed_by, sent_by, created_by, uploaded_by,
--      author_id) the reference becomes null;
--   4. last, the auth.users row, which takes the login with it (identities,
--      sessions, MFA factors, one-time tokens).
-- Kept: the audit log, whose ids are plain uuids, not foreign keys; events,
-- blasts and everything else the organization owns.
--
-- Usage: supabase.rpc("delete_my_account") -> [{ bucket_id, name }, ...]
-- Errors: 42501 not signed in, or an admin or manager.
create function public.delete_my_account() returns table (bucket_id text, name text)
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Sign in to delete your account' using errcode = '42501';
  end if;
  -- Locked first, so a promotion to staff can't land while this runs.
  perform 1 from public.users where id = me for update;
  perform 1 from public.memberships where user_id = me for update;
  if exists (select 1 from public.memberships where user_id = me and role in ('admin', 'manager')) then
    raise exception 'Admins and managers cannot delete their own account' using errcode = '42501';
  end if;

  return query
    select o.bucket_id, o.name from storage.objects o
    where o.bucket_id in ('resumes', 'registration-files', 'signed-waivers', 'avatars')
      and (storage.foldername(o.name))[1] in (select v.id::text from public.volunteers v where v.user_id = me)
    order by o.bucket_id, o.name;

  delete from public.volunteers where user_id = me;
  delete from public.memberships where user_id = me;
  delete from public.users where id = me;
  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
