-- Profile saves in one transaction: update_volunteer_profile,
-- update_my_onboarding_details and create_my_volunteer_profile.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a5 manager, a1 and a2 volunteers with profiles, a3 and a4
-- members without one; b0 admin and b1 volunteer of org B.
-- a1 starts with monday morning and friday evening.

begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

delete from public.organizations;

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a2', 'two.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a3', 'three.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a4', 'four.a@example.com'),
  ('20000000-0000-0000-0000-0000000000b0', 'admin.b@example.com'),
  ('20000000-0000-0000-0000-0000000000b1', 'one.b@example.com');

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Org A'),
  ('10000000-0000-0000-0000-00000000000b', 'Org B');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'manager'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000b0', '10000000-0000-0000-0000-00000000000b', 'admin'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'volunteer');

insert into public.volunteers (id, user_id, phone, location, skills, date_of_birth, emergency_contact_name, consent_accepted_at) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1', '555-0001', 'Old town', '{Cooking}', '1990-05-01', 'Em', '2026-01-01'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2', '555-0002', 'Two town', '{}', null, null, null),
  ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1', '555-0009', 'B town', '{}', null, null, null);
insert into public.volunteer_availability (volunteer_id, weekday, shift) values
  ('30000000-0000-0000-0000-0000000000a1', 'monday', 'morning'),
  ('30000000-0000-0000-0000-0000000000a1', 'friday', 'evening'),
  ('30000000-0000-0000-0000-0000000000a2', 'sunday', 'afternoon');

-- What a1's profile and availability hold, read as the owner.
create function pg_temp.a1_profile() returns text language sql as $$
  select concat_ws(' | ', phone, location, array_to_string(skills, ','), coalesce(emergency_contact_name, '-'), date_of_birth::text, status::text, consent_accepted_at::date::text)
  from public.volunteers where id = '30000000-0000-0000-0000-0000000000a1'
$$;
create function pg_temp.slots(target uuid) returns text language sql as $$
  select coalesce(string_agg(weekday || ' ' || shift, ', ' order by weekday, shift), '')
  from public.volunteer_availability where volunteer_id = target
$$;

-- Who may call them --------------------------------------------------------------------------

select ok(not has_function_privilege('anon', 'public.update_volunteer_profile(uuid, text, text, text[], jsonb, text, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.update_my_onboarding_details(text, text, jsonb, date)', 'execute')
  and not has_function_privilege('anon', 'public.create_my_volunteer_profile(text, text, date, jsonb)', 'execute'),
  'signed-out callers cannot run any of the saves');
select ok(has_function_privilege('authenticated', 'public.update_volunteer_profile(uuid, text, text, text[], jsonb, text, text, text)', 'execute')
  and has_function_privilege('authenticated', 'public.update_my_onboarding_details(text, text, jsonb, date)', 'execute')
  and has_function_privilege('authenticated', 'public.create_my_volunteer_profile(text, text, date, jsonb)', 'execute'),
  'signed-in callers can');
select is((select array_agg(prosecdef order by proname) from pg_proc
  where proname in ('update_volunteer_profile', 'update_my_onboarding_details', 'create_my_volunteer_profile', 'replace_volunteer_availability')),
  array[false, false, false, false], 'all run as the caller, so the existing policies decide');

-- update_volunteer_profile: staff ------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select is(public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-1111', 'New town', '{Driving,Tutoring}',
    '[{"weekday": "tuesday", "shift": "evening"}, {"weekday": "saturday", "shift": "morning"}]', 'Kim', '555-2222', 'Sister'),
  '30000000-0000-0000-0000-0000000000a1'::uuid, 'an admin saves a volunteer''s profile and gets their id back');
reset role;
select is(pg_temp.a1_profile(), '555-1111 | New town | Driving,Tutoring | Kim | 1990-05-01 | pending | 2026-01-01',
  'the profile fields are stored; status and consent are left alone');
select is(pg_temp.slots('30000000-0000-0000-0000-0000000000a1'), 'tuesday evening, saturday morning', 'the availability is replaced, not added to');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select is(public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-1112', 'New town', '{}',
    '[{"weekday": "monday", "shift": "morning"}, {"weekday": "monday", "shift": "morning"}]'),
  '30000000-0000-0000-0000-0000000000a1'::uuid, 'a manager can too');
reset role;
select is(pg_temp.a1_profile(), '555-1112 | New town |  | - | 1990-05-01 | pending | 2026-01-01', 'an emergency contact left out is stored as none');
select is(pg_temp.slots('30000000-0000-0000-0000-0000000000a1'), 'monday morning', 'a pair given twice is saved once');

-- A bad slot leaves everything as it was.
set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select throws_ok($$ select public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-9999', 'Bad town', '{}',
    '[{"weekday": "friday", "shift": "evening"}, {"weekday": "funday", "shift": "morning"}]') $$,
  '22P02', null, 'an unknown day is refused');
reset role;
select is(pg_temp.a1_profile(), '555-1112 | New town |  | - | 1990-05-01 | pending | 2026-01-01', 'a bad slot leaves the profile untouched');
select is(pg_temp.slots('30000000-0000-0000-0000-0000000000a1'), 'monday morning', 'a bad slot leaves the old availability untouched');

set local role authenticated;
select throws_ok($$ select public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-9999', 'Bad town', '{}',
    '[{"weekday": "friday"}]') $$,
  '23502', null, 'a pair missing its shift is refused');
select throws_ok($$ select public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-9999', 'Bad town', '{}',
    '{"weekday": "friday", "shift": "evening"}') $$,
  '22023', 'Availability must be a list of day and shift pairs', 'availability that is not a list is refused');
select throws_ok($$ select public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-9999', 'Bad town', '{}', null) $$,
  '22023', 'Availability must be a list of day and shift pairs', 'and so is none at all');
select throws_ok($$ select public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', repeat('5', 51), 'Bad town', '{}',
    '[{"weekday": "friday", "shift": "evening"}]') $$,
  '23514', null, 'a profile field that breaks a rule undoes the availability too');
reset role;
select is(pg_temp.a1_profile() || ' / ' || pg_temp.slots('30000000-0000-0000-0000-0000000000a1'),
  '555-1112 | New town |  | - | 1990-05-01 | pending | 2026-01-01 / monday morning', 'none of those changed anything');

-- update_volunteer_profile: callers who may not edit this volunteer ---------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is(public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-6666', 'Hijacked', '{}',
    '[{"weekday": "sunday", "shift": "evening"}]'), null, 'another organization''s admin gets nothing back');
reset role;
select is(pg_temp.a1_profile() || ' / ' || pg_temp.slots('30000000-0000-0000-0000-0000000000a1'),
  '555-1112 | New town |  | - | 1990-05-01 | pending | 2026-01-01 / monday morning', 'and changes nothing');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select is(public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-6666', 'Hijacked', '{}',
    '[{"weekday": "sunday", "shift": "evening"}]'), null, 'another volunteer gets nothing back');
reset role;
select is(pg_temp.a1_profile() || ' / ' || pg_temp.slots('30000000-0000-0000-0000-0000000000a1'),
  '555-1112 | New town |  | - | 1990-05-01 | pending | 2026-01-01 / monday morning', 'and changes nothing');
select is(pg_temp.slots('30000000-0000-0000-0000-0000000000a2'), 'sunday afternoon', 'not even their own availability');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select is(public.update_volunteer_profile('30000000-0000-0000-0000-0000000000b1', '555-6666', 'Hijacked', '{}',
    '[{"weekday": "sunday", "shift": "evening"}]'), null, 'staff cannot reach a volunteer of another organization');
select is(public.update_volunteer_profile('00000000-0000-0000-0000-000000000000', '555-6666', 'Nowhere', '{}', '[]'), null,
  'an unknown id reads the same as one the caller cannot see');
reset role;
select is((select phone from public.volunteers where id = '30000000-0000-0000-0000-0000000000b1') || ' / ' || pg_temp.slots('30000000-0000-0000-0000-0000000000b1'),
  '555-0009 / ', 'org B''s volunteer is unchanged');

-- A volunteer saving their own full profile.
set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is(public.update_volunteer_profile('30000000-0000-0000-0000-0000000000a1', '555-3333', 'Own town', '{Cooking}',
    '[{"weekday": "wednesday", "shift": "afternoon"}]', 'Em', '555-4444', 'Parent'),
  '30000000-0000-0000-0000-0000000000a1'::uuid, 'a volunteer saves their own profile');
reset role;
select is(pg_temp.a1_profile() || ' / ' || pg_temp.slots('30000000-0000-0000-0000-0000000000a1'),
  '555-3333 | Own town | Cooking | Em | 1990-05-01 | pending | 2026-01-01 / wednesday afternoon', 'their own save is stored');

-- update_my_onboarding_details -----------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is(public.update_my_onboarding_details('555-5555', 'Wizard town', '[{"weekday": "thursday", "shift": "morning"}]', '1991-02-03'),
  '30000000-0000-0000-0000-0000000000a1'::uuid, 'a volunteer saves their onboarding details');
reset role;
select is(pg_temp.a1_profile() || ' / ' || pg_temp.slots('30000000-0000-0000-0000-0000000000a1'),
  '555-5555 | Wizard town | Cooking | Em | 1991-02-03 | pending | 2026-01-01 / thursday morning',
  'phone, location, date of birth and availability are stored; skills and contact are left alone');

set local role authenticated;
select is(public.update_my_onboarding_details('555-5556', 'Profile town', '[{"weekday": "thursday", "shift": "evening"}]'),
  '30000000-0000-0000-0000-0000000000a1'::uuid, 'My Profile saves without a date of birth');
reset role;
select is(pg_temp.a1_profile(), '555-5556 | Profile town | Cooking | Em | 1991-02-03 | pending | 2026-01-01', 'which keeps the stored one');

set local role authenticated;
select throws_ok($$ select public.update_my_onboarding_details('555-0000', 'Bad town', '[{"weekday": "thursday", "shift": "midnight"}]') $$,
  '22P02', null, 'an unknown shift is refused');
select throws_ok($$ select public.update_my_onboarding_details('555-0000', 'Bad town', '[{"weekday": "thursday", "shift": "morning"}]', '2999-01-01') $$,
  '23514', null, 'a date of birth in the future is refused');
reset role;
select is(pg_temp.a1_profile() || ' / ' || pg_temp.slots('30000000-0000-0000-0000-0000000000a1'),
  '555-5556 | Profile town | Cooking | Em | 1991-02-03 | pending | 2026-01-01 / thursday evening',
  'a bad save leaves the profile and the old availability untouched');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select is(public.update_my_onboarding_details('555-7777', 'Two town', '[{"weekday": "monday", "shift": "evening"}]'),
  '30000000-0000-0000-0000-0000000000a2'::uuid, 'another volunteer saves only their own details');
reset role;
select is(pg_temp.slots('30000000-0000-0000-0000-0000000000a1') || ' / ' || pg_temp.slots('30000000-0000-0000-0000-0000000000a2'),
  'thursday evening / monday evening', 'and a1''s availability is untouched');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';
select is(public.update_my_onboarding_details('555-8888', 'No town', '[{"weekday": "monday", "shift": "evening"}]'), null,
  'someone without a profile gets nothing back');

-- create_my_volunteer_profile -------------------------------------------------------------------

select ok(public.create_my_volunteer_profile('555-8888', 'New here', '1995-06-07',
    '[{"weekday": "saturday", "shift": "afternoon"}, {"weekday": "sunday", "shift": "morning"}]') is not null,
  'a member without a profile creates one');
reset role;
select is((select concat_ws(' | ', v.phone, v.location, v.date_of_birth::text, v.organization_id::text, v.status::text) || ' / ' || pg_temp.slots(v.id)
  from public.volunteers v where v.user_id = '20000000-0000-0000-0000-0000000000a3'),
  '555-8888 | New here | 1995-06-07 | 10000000-0000-0000-0000-00000000000a | pending / saturday afternoon, sunday morning',
  'the profile joins their organization as pending, with its availability');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';
select throws_ok($$ select public.create_my_volunteer_profile('555-0000', 'Bad town', '1995-06-07', '[{"weekday": "caturday", "shift": "morning"}]') $$,
  '22P02', null, 'a first save with a bad slot is refused');
reset role;
select is((select count(*) from public.volunteers where user_id = '20000000-0000-0000-0000-0000000000a4'), 0::bigint,
  'and leaves no profile behind, so the next attempt can create it');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select throws_ok($$ select public.create_my_volunteer_profile('555-0000', 'Twice', '1995-06-07', '[{"weekday": "monday", "shift": "morning"}]') $$,
  '23505', null, 'a second profile is refused');
reset role;
select is(pg_temp.slots('30000000-0000-0000-0000-0000000000a1'), 'thursday evening', 'without touching the first one''s availability');

select * from finish();
rollback;
