-- Fields the newest designs show that had nowhere to live: an event cover
-- image, host and directions; editable attendance hours; date of birth; the
-- resume's own file name and size; helper text on a custom question.
--
-- Errors: 42501 when a volunteer tries to change hours.

-------------------------------------------------------------------------------
-- Events: cover image, host, directions
-------------------------------------------------------------------------------

alter table public.events
  add column cover_image_path text,
  add column host_name text,
  add column additional_directions text,
  -- A cover is a file directly inside the organization's own folder.
  add constraint events_cover_image_path_own_folder
    check (cover_image_path is null or cover_image_path ~ ('^' || organization_id::text || '/[^/]{1,100}$')),
  add constraint events_host_name_length check (char_length(host_name) <= 200),
  add constraint events_additional_directions_length check (char_length(additional_directions) <= 2000);

grant insert (cover_image_path, host_name, additional_directions),
  update (cover_image_path, host_name, additional_directions)
  on table public.events to authenticated;

-- Covers are shown to every volunteer on cards and lists, so the bucket is
-- public to read: nothing about an event's cover is private, and a public URL
-- needs no signing on each page load. Path: event-covers/{organization_id}/{filename}.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- Staff add and remove covers in their own organization's folder. There is no
-- update policy, so a file can't be overwritten in place.
create policy "event covers: staff upload in own org"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-covers'
    and (select private.is_staff())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

create policy "event covers: staff remove in own org"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'event-covers'
    and (select private.is_staff())
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

-------------------------------------------------------------------------------
-- Attendance hours
-------------------------------------------------------------------------------

-- Hours credited for an attended signup. Null means the event's own length,
-- which is what every signup counted as until now. Only someone who attended
-- has hours.
alter table public.registrations
  add column hours numeric(5, 2),
  add constraint registrations_hours_range check (hours >= 0 and hours <= 24),
  add constraint registrations_hours_only_when_attended check (hours is null or attendance_status = 'attended');

grant update (hours) on table public.registrations to authenticated;

-- As before, plus: hours are a staff edit, like attendance and answers.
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
    if (new.attendance_status, new.custom_responses, new.hours)
      is distinct from (old.attendance_status, old.custom_responses, old.hours) then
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

-------------------------------------------------------------------------------
-- Volunteers: date of birth
-------------------------------------------------------------------------------

alter table public.volunteers
  add column date_of_birth date,
  add constraint volunteers_date_of_birth_range
    check (date_of_birth > date '1900-01-01' and date_of_birth <= current_date);

grant insert (date_of_birth), update (date_of_birth) on table public.volunteers to authenticated;

-------------------------------------------------------------------------------
-- Applications: the resume as the applicant named it
-------------------------------------------------------------------------------

-- The stored file gets a generated name (nothing the applicant typed goes into
-- a storage path), so the original name and size are kept here for display.
alter table public.applications
  add column resume_file_name text,
  add column resume_file_size integer,
  add constraint applications_resume_file_name_length check (char_length(resume_file_name) between 1 and 255),
  add constraint applications_resume_file_size_range check (resume_file_size > 0 and resume_file_size <= 5242880),
  add constraint applications_resume_details_need_resume
    check (resume_path is not null or (resume_file_name is null and resume_file_size is null));

grant insert (resume_file_name, resume_file_size) on table public.applications to authenticated;

-------------------------------------------------------------------------------
-- Custom questions: helper text
-------------------------------------------------------------------------------

alter table public.custom_fields
  add column description text,
  add constraint custom_fields_description_length check (char_length(description) <= 500);

grant insert (description), update (description) on table public.custom_fields to authenticated;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
