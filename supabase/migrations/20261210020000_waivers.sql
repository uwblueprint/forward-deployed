-- Waivers (S6). The designers' comment on onboarding: "the user has to
-- download the document and then upload an edited copy. Include here and in
-- event management." The CRM profile shows the signed copy under Documents.
--
-- Two kinds of file:
--   - the blank waiver staff provide: one for the organization (onboarding)
--     and optionally one per event (registration). Private bucket `waivers`,
--     path {organization_id}/{filename}; staff upload, members of the
--     organization download.
--   - the copy a volunteer signs and uploads: private bucket `signed-waivers`,
--     path {volunteer_id}/{filename}, recorded in public.signed_waivers.
--
-- Rules chosen where the designs are silent:
--   - blank waivers are PDFs (5 MB); signed copies are PDFs or photos of the
--     signed paper (5 MB);
--   - a signed copy is never replaced: signing again (say after the waiver
--     changes) adds a new row, and the newest row for an organization or event
--     is the current one. Volunteers can't update or delete a row, or remove or
--     overwrite a file a row names. Staff read them; nobody else does;
--   - event_id null means the organization's waiver; otherwise the event's.
--     The database doesn't require a signed copy before applying or
--     registering; the app asks for one when a waiver exists.
--
-- Errors: 42501 not allowed, 23514 a path outside its owner's folder.

-------------------------------------------------------------------------------
-- The blank waiver
-------------------------------------------------------------------------------

alter table public.organizations
  add column waiver_path text,
  add constraint organizations_waiver_path_own_folder
    check (waiver_path is null or waiver_path ~ ('^' || id::text || '/[^/]{1,100}$'));

-- Organization settings: admins only, through the organizations update policy.
grant update (waiver_path) on table public.organizations to authenticated;

alter table public.events
  add column waiver_path text,
  add constraint events_waiver_path_own_folder
    check (waiver_path is null or waiver_path ~ ('^' || organization_id::text || '/[^/]{1,100}$'));

grant insert (waiver_path), update (waiver_path) on table public.events to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('waivers', 'waivers', false, 5242880, array['application/pdf']);

-- Staff add and remove blank waivers in their organization's folder; no
-- update policy, so a file can't be overwritten in place.
create policy "waivers: staff upload in own org"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'waivers'
    and (select private.is_staff())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

create policy "waivers: staff remove in own org"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'waivers'
    and (select private.is_staff())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

-- Every member downloads the blank waiver, pending volunteers included: they
-- sign the organization's one while onboarding.
create policy "waivers: members read own org"
  on storage.objects for select to authenticated
  using (bucket_id = 'waivers' and (storage.foldername(name))[1] = (select private.current_org_id())::text);

-------------------------------------------------------------------------------
-- The signed copy
-------------------------------------------------------------------------------

create table public.signed_waivers (
  id uuid primary key default gen_random_uuid(),
  volunteer_id uuid not null references public.volunteers (id) on delete cascade,
  event_id uuid references public.events (id) on delete cascade, -- null: the organization's waiver
  storage_path text not null unique,
  -- The stored file gets a generated name; the original name and size are
  -- kept for display, like a resume's.
  file_name text,
  file_size integer,
  uploaded_at timestamptz not null default now(),
  constraint signed_waivers_storage_path_own_folder check (storage_path ~ ('^' || volunteer_id::text || '/[^/]{1,100}$')),
  constraint signed_waivers_file_name_length check (char_length(file_name) between 1 and 255),
  constraint signed_waivers_file_size_range check (file_size > 0 and file_size <= 5242880)
);

create index on public.signed_waivers (volunteer_id, event_id, uploaded_at desc);
create index on public.signed_waivers (event_id) where event_id is not null;

alter table public.signed_waivers enable row level security;

-- Insert-only for volunteers: no update grant, no delete grant.
revoke all on table public.signed_waivers from anon, authenticated;
grant select, insert, update, delete on table public.signed_waivers to service_role;
grant select on table public.signed_waivers to authenticated;
grant insert (volunteer_id, event_id, storage_path, file_name, file_size) on table public.signed_waivers to authenticated;

create policy "signed_waivers: read own, staff read own org"
  on public.signed_waivers for select to authenticated
  using (
    volunteer_id = (select private.current_volunteer_id())
    or ((select private.is_staff()) and volunteer_id in (select private.my_org_volunteer_ids()))
  );

-- A volunteer records their own copy, for their organization or for an event
-- they can see (the events subquery runs under the events policy).
create policy "signed_waivers: volunteers add their own"
  on public.signed_waivers for insert to authenticated
  with check (
    volunteer_id = (select private.current_volunteer_id())
    and (event_id is null or exists (select 1 from public.events e where e.id = signed_waivers.event_id))
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signed-waivers', 'signed-waivers', false, 5242880,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

-- Definer: a storage policy asks this about paths, and the answer must not
-- depend on which rows the caller can read.
create function private.signed_waiver_is_submitted(path text) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.signed_waivers where storage_path = path) $$;

-- Same shape as resumes: read and upload in your own folder, remove only what
-- no row names, never overwrite.
create policy "signed waivers: volunteer reads own"
  on storage.objects for select to authenticated
  using (bucket_id = 'signed-waivers' and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text);

create policy "signed waivers: volunteer uploads own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'signed-waivers'
    and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text
    and not private.signed_waiver_is_submitted(name)
  );

create policy "signed waivers: volunteer removes unsubmitted"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'signed-waivers'
    and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text
    and not private.signed_waiver_is_submitted(name)
  );

create policy "signed waivers: staff read own org"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'signed-waivers'
    and (select private.is_staff())
    and (storage.foldername(name))[1] in (select v::text from private.my_org_volunteer_ids() v)
  );

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
