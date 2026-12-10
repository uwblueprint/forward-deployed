-- Internal notes as a thread (S14). public.application_notes is one note per
-- application (its primary key is application_id), last editor only; the
-- CRM's "Internal notes" component is a thread: a "Type your note..." box,
-- then entries with author and time. This adds the thread next to it and
-- leaves application_notes (and decide_application's note) unchanged.
--
-- Same audience as application_notes: admins of the organization, never on
-- their own application. Rules chosen where the designs are silent: an entry
-- can't be edited (write a new one); its author can delete it.
--
-- Errors: 42501 not allowed, 23514 a blank or oversized note.

create table public.application_note_entries (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  body text not null,
  author_id uuid references public.users (id) on delete set null, -- set by the database
  created_at timestamptz not null default now(),
  constraint application_note_entries_body_text check (body ~ '\S' and char_length(body) <= 5000)
);

create index on public.application_note_entries (application_id, created_at);
create index on public.application_note_entries (author_id);

alter table public.application_note_entries enable row level security;

revoke all on table public.application_note_entries from anon, authenticated;
grant select, insert, update, delete on table public.application_note_entries to service_role;
grant select, delete on table public.application_note_entries to authenticated;
grant insert (application_id, body) on table public.application_note_entries to authenticated;

create function private.stamp_application_note_entry() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not (select private.is_trusted_role()) then
    new.author_id = (select auth.uid());
  end if;
  return new;
end;
$$;

create trigger stamp_application_note_entry
  before insert on public.application_note_entries
  for each row execute function private.stamp_application_note_entry();

create policy "application_note_entries: admins read own org"
  on public.application_note_entries for select to authenticated
  using (application_id in (select private.my_admin_application_ids()));

create policy "application_note_entries: admins create in own org"
  on public.application_note_entries for insert to authenticated
  with check (application_id in (select private.my_admin_application_ids()));

create policy "application_note_entries: authors delete their own"
  on public.application_note_entries for delete to authenticated
  using (author_id = (select auth.uid()) and application_id in (select private.my_admin_application_ids()));

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
