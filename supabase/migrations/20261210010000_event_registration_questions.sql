-- Per-event registration questions (S5). The Registration dialog on the
-- create form asks each event's own questions, in five types: Short Answer
-- (text), Long Answer (textarea), Single-select (select), Multi-select
-- (multiselect) and File upload (file, new here).
--
-- An event's questions live in custom_fields with event_id set; a null
-- event_id is an organization-wide question, as before. A registration
-- answers the organization's registration questions first, then its event's,
-- each in position order.
--
-- Who writes what:
--   - application questions and organization-wide registration questions:
--     admins only, as before;
--   - an event's questions: staff (admins and managers) of its organization,
--     the same people who manage the event.
-- Members read an event's questions while they can see the event.
--
-- File answers: the volunteer uploads to the private registration-files
-- bucket, in their own folder, then registers with the file's path as the
-- answer. The database checks the path is a file directly inside the
-- registration's volunteer's folder; it does not check that the file exists.
-- Once a registration names a file, the volunteer can't remove it, and nothing
-- can be uploaded at that path again (the same idea as resumes).
--
-- Errors: 42501 not allowed, 22023 the ids aren't exactly the current questions
-- (reorder), 23514 a question that breaks a rule.

-------------------------------------------------------------------------------
-- Questions belong to an event, in the same organization
-------------------------------------------------------------------------------

-- Lets a table name an event together with its organization, so a foreign
-- key can hold both and the two can never disagree. Event ids and
-- organization ids never change after insert.
alter table public.events add constraint events_id_organization_id_key unique (id, organization_id);

alter table public.custom_fields
  add column event_id uuid,
  add constraint custom_fields_event_fkey foreign key (event_id, organization_id)
    references public.events (id, organization_id) on delete cascade,
  -- Only registrations are asked per event; applications are organization-wide.
  add constraint custom_fields_event_questions_are_registration
    check (event_id is null or entity_type = 'registration'),
  drop constraint custom_fields_field_type_check,
  add constraint custom_fields_field_type_check
    check (field_type in ('text', 'textarea', 'number', 'date', 'select', 'multiselect', 'checkbox', 'file')),
  -- A file needs a registration to hang off; applications already take a resume.
  add constraint custom_fields_file_only_on_registration
    check (field_type <> 'file' or entity_type = 'registration'),
  -- Managers now write questions too, so the database holds the form's limits:
  -- 500 characters for the question, at most 100 options of 200 characters.
  add constraint custom_fields_field_name_length check (char_length(field_name) <= 500),
  add constraint custom_fields_options_size check (char_length(options::text) <= 25000);

create index custom_fields_event_id_idx on public.custom_fields (event_id, position) where event_id is not null;

-- Set on create only: a question doesn't move between events.
grant insert (event_id) on table public.custom_fields to authenticated;

drop policy "custom_fields: members read own org" on public.custom_fields;
drop policy "custom_fields: admins create in own org" on public.custom_fields;
drop policy "custom_fields: admins update in own org" on public.custom_fields;
drop policy "custom_fields: admins delete in own org" on public.custom_fields;

-- The events subquery runs as the caller, under the events policy, so an
-- event's questions are visible exactly while the event is.
create policy "custom_fields: members read own org and visible events"
  on public.custom_fields for select to authenticated
  using (
    organization_id = (select private.current_org_id())
    and (event_id is null or exists (select 1 from public.events e where e.id = custom_fields.event_id))
  );

create policy "custom_fields: admins or event staff create in own org"
  on public.custom_fields for insert to authenticated
  with check (
    organization_id = (select private.current_org_id())
    and ((select private.is_admin()) or ((select private.is_staff()) and event_id in (select private.my_org_event_ids())))
  );

create policy "custom_fields: admins or event staff update in own org"
  on public.custom_fields for update to authenticated
  using (
    organization_id = (select private.current_org_id())
    and ((select private.is_admin()) or ((select private.is_staff()) and event_id in (select private.my_org_event_ids())))
  )
  with check (
    organization_id = (select private.current_org_id())
    and ((select private.is_admin()) or ((select private.is_staff()) and event_id in (select private.my_org_event_ids())))
  );

create policy "custom_fields: admins or event staff delete in own org"
  on public.custom_fields for delete to authenticated
  using (
    organization_id = (select private.current_org_id())
    and ((select private.is_admin()) or ((select private.is_staff()) and event_id in (select private.my_org_event_ids())))
  );

-------------------------------------------------------------------------------
-- Reordering: the organization's questions, or one event's
-------------------------------------------------------------------------------

-- As before for the organization's questions (admins only; event questions
-- are left out, so the settings page's list is exactly the organization-wide
-- ones). With target_event_id, reorders that event's questions, for staff of
-- its organization. Runs as the caller, so RLS still applies.
-- Usage: supabase.rpc("reorder_custom_fields", { target_entity_type, ordered_ids, target_event_id? })
-- Errors: 42501 not allowed, 22023 the ids aren't exactly the current questions.
drop function public.reorder_custom_fields(text, uuid[]);
create function public.reorder_custom_fields(target_entity_type text, ordered_ids uuid[], target_event_id uuid default null)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  org uuid := (select private.current_org_id());
  current_ids uuid[];
begin
  if target_event_id is null and not coalesce((select private.is_admin()), false) then
    raise exception 'Only admins can reorder questions' using errcode = '42501';
  end if;
  if target_event_id is not null and not (
    coalesce((select private.is_staff()), false) and target_event_id in (select private.my_org_event_ids())
  ) then
    raise exception 'Only staff of the event''s organization can reorder its questions' using errcode = '42501';
  end if;

  -- Locks the rows, so two reorders at once run one after the other.
  select coalesce(array_agg(id order by id), '{}') into current_ids
  from (
    select id from public.custom_fields
    where organization_id = org and entity_type = target_entity_type
      and event_id is not distinct from target_event_id
    for update
  ) locked;

  if current_ids is distinct from coalesce((select array_agg(id order by id) from unnest(ordered_ids) as given(id)), '{}') then
    raise exception 'The questions changed; reload and try again' using errcode = '22023';
  end if;

  update public.custom_fields field
  set position = given.place - 1
  from unnest(ordered_ids) with ordinality as given(id, place)
  where field.id = given.id and field.position is distinct from given.place - 1;
end;
$$;

revoke execute on function public.reorder_custom_fields(text, uuid[], uuid) from public, anon;
grant execute on function public.reorder_custom_fields(text, uuid[], uuid) to authenticated;

-------------------------------------------------------------------------------
-- Answers
-------------------------------------------------------------------------------

-- A file answer is the uploaded file's storage path, as text. Which folder it
-- must be in is checked in check_answers, which knows the volunteer.
create or replace function private.answer_matches_type(field public.custom_fields, value jsonb) returns boolean
language plpgsql stable set search_path = ''
as $$
begin
  case field.field_type
    when 'text', 'textarea' then return jsonb_typeof(value) = 'string';
    when 'number' then return jsonb_typeof(value) = 'number';
    when 'checkbox' then return jsonb_typeof(value) = 'boolean';
    when 'select' then return jsonb_typeof(value) = 'string' and field.options @> jsonb_build_array(value);
    when 'multiselect' then return jsonb_typeof(value) = 'array' and field.options @> value
      and not exists (select 1 from jsonb_array_elements(value) item where jsonb_typeof(item) <> 'string');
    when 'file' then return jsonb_typeof(value) = 'string';
    when 'date' then
      if jsonb_typeof(value) <> 'string' or value #>> '{}' !~ '^\d{4}-\d{2}-\d{2}$' then
        return false;
      end if;
      begin
        perform (value #>> '{}')::date;
      exception when others then
        return false; -- e.g. 2026-02-30
      end;
      return true;
    else return false;
  end case;
end;
$$;

-- As before (same rules as validateCustomFieldAnswers in
-- src/lib/customFieldAnswers.ts), plus:
--   - a new registration is checked against the organization's registration
--     questions and its event's own questions, saved together in `questions`
--     (organization-wide first, then the event's, each in position order);
--   - a file answer must be a file directly inside the volunteer's own folder
--     ({volunteer_id}/{filename}), never someone else's.
-- Still runs as the caller (not security definer), so it only reads questions
-- the caller can already see.
create or replace function private.check_answers() returns trigger
language plpgsql set search_path = ''
as $$
declare
  is_application boolean := tg_table_name = 'applications';
  row_data jsonb := to_jsonb(new);
  answers jsonb := row_data -> (case when is_application then 'responses' else 'custom_responses' end);
  own_folder text := row_data ->> 'volunteer_id';
  target_event uuid := case when is_application then null else (row_data ->> 'event_id')::uuid end;
  asked jsonb;
  org uuid;
  field public.custom_fields;
  value jsonb;
  kept jsonb := '{}';
begin
  if jsonb_typeof(answers) <> 'object' then
    raise exception 'Answers must be an object keyed by question id' using errcode = '22023';
  end if;

  -- Rows saved before snapshots existed have none; they use the current questions.
  if tg_op = 'UPDATE' and old.questions <> '[]'::jsonb then
    asked := old.questions;
  else
    if is_application then
      select organization_id into org from public.volunteers where id = own_folder::uuid;
    else
      select organization_id into org from public.events where id = target_event;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'field_name', field_name, 'field_type', field_type, 'options', options, 'required', required
      ) order by event_id is not null, position, id), '[]')
    into asked
    from public.custom_fields
    where organization_id = org
      and entity_type = case when is_application then 'application' else 'registration' end
      and (event_id is null or event_id = target_event);
  end if;
  new.questions := asked;

  for field in select * from jsonb_populate_recordset(null::public.custom_fields, asked) loop
    value := answers -> field.id::text;
    -- Blank text (empty, or only spaces and line breaks) is no answer at all.
    if value is null or value = 'null' or value = '[]'
      or (jsonb_typeof(value) = 'string' and (value #>> '{}') !~ '\S') then
      if field.required then
        raise exception '% is required', field.field_name using errcode = '22023';
      end if;
    elsif not private.answer_matches_type(field, value)
      or (field.field_type = 'file' and (value #>> '{}') !~ ('^' || own_folder || '/[^/]{1,100}$')) then
      raise exception '% has an invalid value', field.field_name using errcode = '22023';
    else
      kept := kept || jsonb_build_object(field.id::text, value);
    end if;
  end loop;

  if is_application then
    new.responses := kept;
  else
    new.custom_responses := kept;
  end if;
  return new;
end;
$$;

-------------------------------------------------------------------------------
-- Uploaded answers: registration-files/{volunteer_id}/{filename}
-------------------------------------------------------------------------------

-- PDFs and images, 5 MB at most, like resumes and covers.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('registration-files', 'registration-files', false, 5242880,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

-- Definer: a storage policy asks this about the caller's own paths, and the
-- answer must not depend on which registrations the caller can read.
create function private.registration_file_is_submitted(path text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.registrations r cross join lateral jsonb_each(r.custom_responses) answer
    where r.volunteer_id = (select private.current_volunteer_id()) and answer.value = to_jsonb(path)
  )
$$;

-- The volunteer reads and uploads in their own folder. There is no update
-- policy, so a file can't be overwritten or moved, and one a registration
-- names can't be deleted or uploaded again.
create policy "registration files: volunteer reads own"
  on storage.objects for select to authenticated
  using (bucket_id = 'registration-files' and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text);

create policy "registration files: volunteer uploads own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'registration-files'
    and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text
    and not private.registration_file_is_submitted(name)
  );

create policy "registration files: volunteer removes unsubmitted"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'registration-files'
    and (storage.foldername(name))[1] = (select private.current_volunteer_id())::text
    and not private.registration_file_is_submitted(name)
  );

-- Compared as text, so a folder that isn't a volunteer id never errors.
create policy "registration files: staff read own org"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'registration-files'
    and (select private.is_staff())
    and (storage.foldername(name))[1] in (select v::text from private.my_org_volunteer_ids() v)
  );

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
