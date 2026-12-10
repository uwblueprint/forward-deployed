-- Recurring events: a series row plus ordinary events that name it.
-- Run: npx supabase test db. Rolls back.
-- Users: a5 manager, a1 approved volunteer, b0 admin of org B.
-- Series: s1 (published dates) and s2 (draft dates) in A, s9 in B.

begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000b0', 'admin.b@example.com');

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Org A'),
  ('10000000-0000-0000-0000-00000000000b', 'Org B');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'manager'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000b0', '10000000-0000-0000-0000-00000000000b', 'admin');

insert into public.volunteers (id, user_id) values ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1');
insert into public.applications (volunteer_id, status) values ('30000000-0000-0000-0000-0000000000a1', 'approved');

insert into public.event_series (id, organization_id, frequency, occurrence_count) values
  ('90000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'weekly', 3),
  ('90000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'daily', 2),
  ('90000000-0000-0000-0000-0000000000b9', '10000000-0000-0000-0000-00000000000b', 'monthly', 2);

-- Shape -------------------------------------------------------------------------------

select throws_ok($$ insert into public.event_series (organization_id, frequency) values ('10000000-0000-0000-0000-00000000000a', 'weekly') $$,
  '23514', null, 'a series ends on a date or after a number of events');
select throws_ok($$ insert into public.event_series (organization_id, frequency, until_date, occurrence_count) values ('10000000-0000-0000-0000-00000000000a', 'weekly', '2027-01-24', 4) $$,
  '23514', null, 'but not both');
select throws_ok($$ insert into public.event_series (organization_id, frequency, occurrence_count) values ('10000000-0000-0000-0000-00000000000a', 'weekly', 53) $$,
  '23514', null, 'at most 52 events');
select throws_ok($$ insert into public.event_series (organization_id, frequency, occurrence_count) values ('10000000-0000-0000-0000-00000000000a', 'yearly', 2) $$,
  '23514', null, 'daily, weekly, biweekly or monthly');
select throws_ok($$ insert into public.events (organization_id, title, starts_at, ends_at, series_id) values
  ('10000000-0000-0000-0000-00000000000a', 'x', now() + interval '1 day', now() + interval '25 hours', '90000000-0000-0000-0000-0000000000b9') $$,
  '23503', null, 'an event cannot join another organization''s series, even server-side');

-- The manager -------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select results_eq($$ insert into public.event_series (organization_id, frequency, until_date) values ('10000000-0000-0000-0000-00000000000a', 'biweekly', '2027-03-01')
    returning created_by $$,
  $$ values ('20000000-0000-0000-0000-0000000000a5'::uuid) $$, 'a manager creates a series; the database records who');
select throws_ok($$ insert into public.event_series (organization_id, frequency, occurrence_count) values ('10000000-0000-0000-0000-00000000000b', 'weekly', 2) $$,
  '42501', null, 'but not in another organization');
select lives_ok($$ insert into public.events (organization_id, status, title, starts_at, ends_at, series_id)
  select '10000000-0000-0000-0000-00000000000a', 'published', 'Weekly shift', now() + n * interval '7 days', now() + n * interval '7 days' + interval '2 hours', '90000000-0000-0000-0000-0000000000a1'
  from generate_series(1, 3) n $$, 'a manager creates every date of the series at once');
select lives_ok($$ insert into public.events (organization_id, status, title, starts_at, ends_at, series_id)
  select '10000000-0000-0000-0000-00000000000a', 'draft', 'Draft daily', now() + n * interval '1 day', now() + n * interval '1 day' + interval '1 hour', '90000000-0000-0000-0000-0000000000a2'
  from generate_series(1, 2) n $$, 'and a series of drafts');
select results_eq($$ update public.event_series set occurrence_count = 4 where id = '90000000-0000-0000-0000-0000000000a1' returning occurrence_count $$,
  $$ values (4) $$, 'a manager edits a series');
select lives_ok($$ update public.events set series_id = null where id = (select id from public.events where series_id = '90000000-0000-0000-0000-0000000000a1' order by starts_at desc limit 1) $$,
  'and takes one date out of it');

-- Who reads a series -------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select results_eq($$ select id from public.event_series $$, $$ values ('90000000-0000-0000-0000-0000000000a1'::uuid) $$,
  'a volunteer reads the series of events they can see, not one of drafts');
select throws_ok($$ insert into public.event_series (organization_id, frequency, occurrence_count) values ('10000000-0000-0000-0000-00000000000a', 'weekly', 2) $$,
  '42501', null, 'a volunteer cannot create a series');
select is_empty($$ update public.event_series set frequency = 'daily' returning id $$, 'or change one');
select is_empty($$ delete from public.event_series returning id $$, 'or delete one');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select results_eq($$ select id from public.event_series $$, $$ values ('90000000-0000-0000-0000-0000000000b9'::uuid) $$,
  'another organization reads only its own');
select is_empty($$ delete from public.event_series where id = '90000000-0000-0000-0000-0000000000a1' returning id $$, 'and cannot delete ours');

-- The 52-event cap ---------------------------------------------------------------------------

reset role;
select lives_ok($$ insert into public.events (organization_id, title, starts_at, ends_at, series_id)
  select '10000000-0000-0000-0000-00000000000a', 'Daily', now() + n * interval '1 day', now() + n * interval '1 day' + interval '1 hour', '90000000-0000-0000-0000-0000000000a2'
  from generate_series(1, 50) n $$, 'a series can reach 52 events');
select throws_ok($$ insert into public.events (organization_id, title, starts_at, ends_at, series_id) values
  ('10000000-0000-0000-0000-00000000000a', 'One too many', now() + interval '60 days', now() + interval '60 days 1 hour', '90000000-0000-0000-0000-0000000000a2') $$,
  '23514', 'A series can have at most 52 events', 'but not a 53rd');
select throws_ok($$ update public.events set series_id = '90000000-0000-0000-0000-0000000000a2' where series_id = '90000000-0000-0000-0000-0000000000a1' $$,
  '23514', 'A series can have at most 52 events', 'moving events into a full series is refused too');

-- Deleting a series -----------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
delete from public.event_series where id = '90000000-0000-0000-0000-0000000000a1';
reset role;
select results_eq($$ select count(*), count(series_id) from public.events where title = 'Weekly shift' $$,
  $$ values (3::bigint, 0::bigint) $$, 'deleting a series keeps its events, as one-off events');

select * from finish();
rollback;
