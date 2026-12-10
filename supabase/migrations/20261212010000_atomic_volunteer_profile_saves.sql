-- Saving a volunteer's profile in one transaction. The app used to update the
-- volunteers row, delete every availability row and insert the new ones as
-- separate API calls, so a failed insert left the volunteer with no
-- availability at all. Each save is now one call: all of it lands or none of
-- it does.
--
-- One function per save the app makes:
--   - update_volunteer_profile: staff editing someone in their organization,
--     or a volunteer editing their own full profile;
--   - update_my_onboarding_details: the onboarding wizard (returning visitor)
--     and My Profile; phone, location, date of birth and availability only;
--   - create_my_volunteer_profile: the wizard's first save.
--
-- Security invoker: the existing policies already decide who may write which
-- row ("volunteers: update self, staff update own org", "volunteers: create
-- own profile", "volunteer_availability: manage own, staff manage own org"),
-- and the existing column grants cover every column written here, so these
-- functions give nobody a right they didn't have.
--
-- Availability is a JSON array of {"weekday", "shift"} pairs, replaced
-- wholesale. A bad pair (an unknown day or shift, or one missing) fails the
-- cast or the not-null check and undoes the whole save. A pair given twice is
-- saved once.
--
-- The updates return the volunteer's id, or null when the caller can't edit
-- that profile (someone else's, another organization's, or none yet), without
-- saying whether it exists.
--
-- Errors: 22023 availability that isn't a list of pairs, 22P02 an unknown day
-- or shift, 23502 a pair missing its day or shift, 23505 a second profile.

-- Runs as the caller, so the availability policy applies to the delete and the insert.
create function private.replace_volunteer_availability(target_volunteer_id uuid, slots jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if jsonb_typeof(slots) is distinct from 'array' then
    raise exception 'Availability must be a list of day and shift pairs' using errcode = '22023';
  end if;
  delete from public.volunteer_availability where volunteer_id = target_volunteer_id;
  insert into public.volunteer_availability (volunteer_id, weekday, shift)
  select distinct target_volunteer_id, slot.weekday, slot.shift
  from jsonb_to_recordset(slots) as slot (weekday public.weekday, shift public.shift);
end;
$$;

-- Never touches status or consent. An emergency contact field left out is
-- stored as none.
create function public.update_volunteer_profile(
  target_volunteer_id uuid,
  new_phone text,
  new_location text,
  new_skills text[],
  new_availability jsonb,
  new_emergency_contact_name text default null,
  new_emergency_contact_phone text default null,
  new_emergency_contact_relationship text default null
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  saved_id uuid;
begin
  -- Locks the volunteer's row, so two saves of the same profile run one after the other.
  update public.volunteers set
    phone = new_phone,
    location = new_location,
    skills = new_skills,
    emergency_contact_name = new_emergency_contact_name,
    emergency_contact_phone = new_emergency_contact_phone,
    emergency_contact_relationship = new_emergency_contact_relationship
  where id = target_volunteer_id
  returning id into saved_id;

  if saved_id is null then
    return null;
  end if;
  perform private.replace_volunteer_availability(saved_id, new_availability);
  return saved_id;
end;
$$;

-- The caller's own profile. A date of birth left out keeps the stored one
-- (My Profile has no date of birth field).
create function public.update_my_onboarding_details(
  new_phone text,
  new_location text,
  new_availability jsonb,
  new_date_of_birth date default null
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  saved_id uuid;
begin
  update public.volunteers set
    phone = new_phone,
    location = new_location,
    date_of_birth = coalesce(new_date_of_birth, date_of_birth)
  where user_id = (select auth.uid())
  returning id into saved_id;

  if saved_id is null then
    return null;
  end if;
  perform private.replace_volunteer_availability(saved_id, new_availability);
  return saved_id;
end;
$$;

-- The wizard's first save. A failed availability insert no longer leaves a
-- profile behind that the next attempt would collide with.
create function public.create_my_volunteer_profile(
  new_phone text,
  new_location text,
  new_date_of_birth date,
  new_availability jsonb
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  saved_id uuid;
begin
  insert into public.volunteers (user_id, phone, location, date_of_birth)
  values ((select auth.uid()), new_phone, new_location, new_date_of_birth)
  returning id into saved_id;

  perform private.replace_volunteer_availability(saved_id, new_availability);
  return saved_id;
end;
$$;

revoke execute on function public.update_volunteer_profile(uuid, text, text, text[], jsonb, text, text, text) from public, anon;
grant execute on function public.update_volunteer_profile(uuid, text, text, text[], jsonb, text, text, text) to authenticated;
revoke execute on function public.update_my_onboarding_details(text, text, jsonb, date) from public, anon;
grant execute on function public.update_my_onboarding_details(text, text, jsonb, date) to authenticated;
revoke execute on function public.create_my_volunteer_profile(text, text, date, jsonb) from public, anon;
grant execute on function public.create_my_volunteer_profile(text, text, date, jsonb) to authenticated;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
