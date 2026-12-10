-- Event roles and attached documents (S15): the create form's "Roles" and
-- "Attach Documents".
--
-- Roles are rows, not free text, so a volunteer can sign up for one and a
-- role can have its own number of spots.
-- Rules chosen where the designs are silent:
--   - a volunteer picks a role when they sign up (registrations.role_id) and
--     can't change it afterwards; staff can, like answers and attendance;
--   - a role with spots takes at most that many registered volunteers, for
--     everyone, staff included, like the event's capacity. A full role refuses
--     ("This role is full"); it has no waitlist of its own. Null spots: no
--     limit beyond the event's;
--   - deleting a role leaves its signups registered, with no role.
--
-- Documents are files staff attach to an event, in the private
-- event-documents bucket under {organization_id}/{filename}. Who reads them:
-- staff of the organization, and approved volunteers who can see the event
-- (published events, plus ones they registered for). Volunteers read them
-- before deciding to sign up, so registering isn't required; pending
-- volunteers, who can't sign up yet, don't.
--
-- Errors: 42501 not allowed, 23514 a full role or a value that breaks a rule.

-------------------------------------------------------------------------------
-- Roles
-------------------------------------------------------------------------------

create table public.event_roles (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null,
  spots integer, -- null: no limit of its own
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_roles_name_text check (name ~ '\S' and char_length(name) <= 100),
  constraint event_roles_spots_range check (spots > 0),
  constraint event_roles_event_id_name_key unique (event_id, name),
  -- Lets a registration name a role together with its event.
  constraint event_roles_id_event_id_key unique (id, event_id)
);

create index on public.event_roles (event_id, position);

create trigger set_updated_at before update on public.event_roles
  for each row execute function private.set_updated_at();
alter table public.event_roles enable row level security;

revoke all on table public.event_roles from anon, authenticated;
grant select, insert, update, delete on table public.event_roles to service_role;
grant select, delete on table public.event_roles to authenticated;
grant insert (event_id, name, spots, position) on table public.event_roles to authenticated;
grant update (name, spots, position) on table public.event_roles to authenticated;

-- The events subquery runs as the caller, under the events policy.
create policy "event_roles: members read with a visible event"
  on public.event_roles for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_roles.event_id));

create policy "event_roles: staff create in own org"
  on public.event_roles for insert to authenticated
  with check ((select private.is_staff()) and event_id in (select private.my_org_event_ids()));

create policy "event_roles: staff update in own org"
  on public.event_roles for update to authenticated
  using ((select private.is_staff()) and event_id in (select private.my_org_event_ids()))
  with check ((select private.is_staff()) and event_id in (select private.my_org_event_ids()));

create policy "event_roles: staff delete in own org"
  on public.event_roles for delete to authenticated
  using ((select private.is_staff()) and event_id in (select private.my_org_event_ids()));

-- The foreign key holds the event too, so a signup can only take a role of
-- its own event. Deleting the role clears role_id only.
alter table public.registrations
  add column role_id uuid,
  add constraint registrations_role_fkey foreign key (role_id, event_id)
    references public.event_roles (id, event_id) on delete set null (role_id);

create index registrations_role_id_idx on public.registrations (role_id) where role_id is not null;

grant insert (role_id), update (role_id) on table public.registrations to authenticated;

-- As before, plus: the role is a staff edit after signing up, like answers,
-- attendance and hours.
create or replace function private.guard_registrations_update() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (select private.is_trusted_role()) then
    return new;
  end if;
  if old.attendance_status is not null and new.attendance_status is null then
    raise exception 'Recorded attendance can be corrected but not cleared' using errcode = '42501';
  end if;
  if not coalesce((select private.is_staff()), false) then
    if (new.attendance_status, new.custom_responses, new.hours, new.role_id)
      is distinct from (old.attendance_status, old.custom_responses, old.hours, old.role_id) then
      raise exception 'Volunteers can only change the status of their registration' using errcode = '42501';
    end if;
    -- The update policy decides the rest for volunteers, as before.
    return new;
  end if;
  if new.attendance_status is not null and new.status = 'cancelled' then
    raise exception 'A cancelled registration cannot have attendance' using errcode = '55000';
  end if;
  if new.attendance_status is distinct from old.attendance_status
    and exists (select 1 from public.events where id = new.event_id and starts_at > now()) then
    raise exception 'Attendance cannot be recorded before the event starts' using errcode = '55000';
  end if;
  return new;
end;
$$;

-- Runs after RLS accepts the row. Locks the event row like
-- enforce_event_capacity, so two people can't both take a role's last spot.
-- Definer because callers can't see other people's registrations.
create function private.enforce_role_spots() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  role_spots integer;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Register at read committed isolation so capacity can be checked';
  end if;
  perform 1 from public.events where id = new.event_id for no key update;
  select spots into role_spots from public.event_roles where id = new.role_id;
  if (select count(*) from public.registrations where role_id = new.role_id and status = 'registered') > role_spots then
    raise exception 'This role is full' using errcode = '23514';
  end if;
  return null;
end;
$$;

create trigger enforce_role_spots
  after insert on public.registrations
  for each row when (new.status = 'registered' and new.role_id is not null)
  execute function private.enforce_role_spots();

create trigger enforce_role_spots_on_update
  after update of status, role_id on public.registrations
  for each row when (
    new.status = 'registered' and new.role_id is not null
    and (old.status <> 'registered' or old.role_id is distinct from new.role_id)
  )
  execute function private.enforce_role_spots();

-- Spots taken in a role, for the caller's organization only.
create function private.role_registered_count(target_role_id uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.registrations r
  where r.role_id = target_role_id and r.status = 'registered'
    and ((select auth.uid()) is null or r.event_id in (select private.my_org_event_ids()))
$$;

-- Selectable like a column: from("event_roles").select("*, role_registration_count").
-- Runs as the caller, so it answers only for roles of events they can see and
-- doesn't reveal who signed up.
create function public.role_registration_count(public.event_roles) returns integer
language sql stable set search_path = ''
as $$ select private.role_registered_count(r.id) from public.event_roles r where r.id = $1.id $$;

revoke execute on function public.role_registration_count(public.event_roles) from public, anon;
grant execute on function public.role_registration_count(public.event_roles) to authenticated, service_role;

-------------------------------------------------------------------------------
-- Documents
-------------------------------------------------------------------------------

create table public.event_documents (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  organization_id uuid not null,
  title text not null,
  storage_path text not null unique,
  file_size integer,
  uploaded_by uuid references public.users (id) on delete set null, -- set by the database
  created_at timestamptz not null default now(),
  -- The event and its organization together, so the path check below holds.
  constraint event_documents_event_fkey foreign key (event_id, organization_id)
    references public.events (id, organization_id) on delete cascade,
  constraint event_documents_title_text check (title ~ '\S' and char_length(title) <= 200),
  constraint event_documents_storage_path_own_folder check (storage_path ~ ('^' || organization_id::text || '/[^/]{1,100}$')),
  constraint event_documents_file_size_range check (file_size > 0 and file_size <= 10485760)
);

create index on public.event_documents (event_id, created_at);
create index on public.event_documents (uploaded_by);

alter table public.event_documents enable row level security;

revoke all on table public.event_documents from anon, authenticated;
grant select, insert, update, delete on table public.event_documents to service_role;
grant select, delete on table public.event_documents to authenticated;
grant insert (event_id, organization_id, title, storage_path, file_size) on table public.event_documents to authenticated;
grant update (title) on table public.event_documents to authenticated;

create function private.stamp_event_document() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not (select private.is_trusted_role()) then
    new.uploaded_by = (select auth.uid());
  end if;
  return new;
end;
$$;

create trigger stamp_event_document
  before insert on public.event_documents
  for each row execute function private.stamp_event_document();

create policy "event_documents: staff, or approved volunteers seeing the event"
  on public.event_documents for select to authenticated
  using (
    ((select private.is_staff()) and organization_id = (select private.current_org_id()))
    or ((select private.is_approved_volunteer()) and exists (select 1 from public.events e where e.id = event_documents.event_id))
  );

create policy "event_documents: staff create in own org"
  on public.event_documents for insert to authenticated
  with check ((select private.is_staff()) and organization_id = (select private.current_org_id()));

create policy "event_documents: staff update in own org"
  on public.event_documents for update to authenticated
  using ((select private.is_staff()) and organization_id = (select private.current_org_id()))
  with check ((select private.is_staff()) and organization_id = (select private.current_org_id()));

create policy "event_documents: staff delete in own org"
  on public.event_documents for delete to authenticated
  using ((select private.is_staff()) and organization_id = (select private.current_org_id()));

-- PDFs, images and Word documents, 10 MB at most.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-documents', 'event-documents', false, 10485760, array[
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

create policy "event documents: staff upload in own org"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-documents'
    and (select private.is_staff())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

create policy "event documents: staff remove in own org"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'event-documents'
    and (select private.is_staff())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

-- Staff read their organization's folder. Anyone else reads a file only while
-- they can read the event_documents row that names it (the subquery runs
-- under that table's policy).
create policy "event documents: staff or readers of the document read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'event-documents'
    and (
      ((select private.is_staff()) and (storage.foldername(name))[1] = (select private.current_org_id())::text)
      or name in (select d.storage_path from public.event_documents d)
    )
  );

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
