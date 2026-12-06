-- Availability as a day x shift grid (FOR-105): the frozen onboarding design
-- lets someone pick any combination of (weekday, shift) independently - e.g.
-- Saturday morning and Tuesday evening, without being available Saturday
-- evening or Tuesday morning. A day-list plus one shift for all of them can't
-- represent that, so this replaces both columns with a proper table.

create table public.volunteer_availability (
  volunteer_id uuid not null references public.volunteers (id) on delete cascade,
  weekday public.weekday not null,
  shift public.shift not null,
  primary key (volunteer_id, weekday, shift)
);

create index on public.volunteer_availability (volunteer_id);

alter table public.volunteers
  drop column availability_days,
  drop column shift_preference;

alter table public.volunteer_availability enable row level security;

revoke all on table public.volunteer_availability from anon, authenticated;
grant select, insert, update, delete on table public.volunteer_availability to service_role;
-- No UPDATE grant: a cell in the grid is either picked or not - toggling one
-- is an insert or a delete, never a column change on an existing row.
grant select, insert, delete on table public.volunteer_availability to authenticated;

create policy "volunteer_availability: manage own, staff manage own org"
  on public.volunteer_availability for all to authenticated
  using (
    volunteer_id = (select private.current_volunteer_id())
    or ((select private.is_staff()) and volunteer_id in (select private.my_org_volunteer_ids()))
  )
  with check (
    volunteer_id = (select private.current_volunteer_id())
    or ((select private.is_staff()) and volunteer_id in (select private.my_org_volunteer_ids()))
  );

-------------------------------------------------------------------------------
-- Resume upload (FOR-105): a required attachment on the application itself,
-- not the standing profile - a volunteer submits a resume with each
-- application, same as their other answers, so it lives on public.applications
-- rather than public.volunteers.
-------------------------------------------------------------------------------

alter table public.applications add column resume_path text;

grant insert (resume_path) on table public.applications to authenticated;

insert into storage.buckets (id, name, public) values ('resumes', 'resumes', false);

-- Path convention: resumes/{volunteer_id}/{filename}. Storage has no
-- knowledge of volunteers or organizations, so policies key off the
-- volunteer_id folder segment directly.
create policy "resumes: volunteer manages own"
  on storage.objects for all to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text)
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text);

create policy "resumes: staff read own org"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'resumes'
    and (select private.is_staff())
    and (storage.foldername(name))[1]::uuid in (select private.my_org_volunteer_ids())
  );

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
