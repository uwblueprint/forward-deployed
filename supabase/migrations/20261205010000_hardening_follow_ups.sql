-- Follow-ups from the blind attack suite and the security review (2026-12).
-- Each closes a gap between a rule the app's forms enforce and what a direct
-- API call could still write.

-------------------------------------------------------------------------------
-- Events are created as a draft or published, under the same rules as a
-- status change. Until now the status rules ran only on update, so staff could
-- insert an event that was already completed, or published after its start.
-------------------------------------------------------------------------------

create function private.guard_event_insert() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (select private.is_trusted_role()) then
    return new;
  end if;
  if new.status not in ('draft', 'published') then
    raise exception 'A new event cannot start as %', new.status using errcode = '55000';
  end if;
  if new.status = 'published' and new.starts_at <= now() then
    raise exception 'An event that has already started cannot be published' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger guard_event_insert
  before insert on public.events
  for each row execute function private.guard_event_insert();

-------------------------------------------------------------------------------
-- A required question is not answered by spaces or line breaks. Blank text is
-- treated like a missing answer: refused when required, dropped when optional.
-- Same rule as a blank rejection message.
-------------------------------------------------------------------------------

create or replace function private.check_answers() returns trigger
language plpgsql set search_path = ''
as $$
declare
  is_application boolean := tg_table_name = 'applications';
  answers jsonb := to_jsonb(new) -> (case when is_application then 'responses' else 'custom_responses' end);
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
      select organization_id into org from public.volunteers where id = (to_jsonb(new) ->> 'volunteer_id')::uuid;
    else
      select organization_id into org from public.events where id = (to_jsonb(new) ->> 'event_id')::uuid;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'field_name', field_name, 'field_type', field_type, 'options', options, 'required', required
      ) order by position, id), '[]')
    into asked
    from public.custom_fields
    where organization_id = org and entity_type = case when is_application then 'application' else 'registration' end;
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
    elsif not private.answer_matches_type(field, value) then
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
-- Text limits no smaller than the forms already apply, or that had none at all. A signed-in
-- volunteer could store megabytes in their own profile through the API.
-------------------------------------------------------------------------------

alter table public.events
  add constraint events_title_not_blank check (title ~ '\S'),
  add constraint events_text_length check (
    char_length(title) <= 200
    and char_length(category) <= 100
    and char_length(location) <= 500
    and char_length(description) <= 10000
    and char_length(requirements) <= 10000
  );

alter table public.volunteers
  add constraint volunteers_text_length check (
    char_length(phone) <= 50
    and char_length(location) <= 300
    and char_length(emergency_contact_name) <= 200
    and char_length(emergency_contact_phone) <= 50
    and char_length(emergency_contact_relationship) <= 100
  ),
  add constraint volunteers_skills_size check (
    cardinality(skills) <= 100 and char_length(array_to_string(skills, '')) <= 5000
  );

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-------------------------------------------------------------------------------
-- New sequences start with no access for service_role either. The hosted
-- project is already in this state; a database built from the migrations
-- kept one leftover permission, which the drift check on main reported.
-------------------------------------------------------------------------------

alter default privileges for role postgres in schema public revoke all on sequences from service_role;
