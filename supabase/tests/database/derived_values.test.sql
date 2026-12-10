-- Derived values: a volunteer's last active date (staff only) and an event's total impact.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a5 manager, a1 a2 a3 approved volunteers (a3 attended nothing), b0 admin of org B.
-- Events: k1 completed 10 days ago (2 hours), k2 completed 3 days ago (3 hours), e1 upcoming, f1 completed in B.

begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a2', 'two.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a3', 'three.a@example.com'),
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
  ('20000000-0000-0000-0000-0000000000b0', '10000000-0000-0000-0000-00000000000b', 'admin'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'volunteer');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2'),
  ('30000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a3'),
  ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1');
insert into public.applications (volunteer_id, status) values
  ('30000000-0000-0000-0000-0000000000a1', 'approved'),
  ('30000000-0000-0000-0000-0000000000a2', 'approved'),
  ('30000000-0000-0000-0000-0000000000a3', 'approved'),
  ('30000000-0000-0000-0000-0000000000b1', 'approved');

insert into public.events (id, organization_id, status, title, starts_at, ends_at) values
  ('40000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000a', 'completed', 'Ten days ago', date_trunc('hour', now()) - interval '10 days', date_trunc('hour', now()) - interval '10 days' + interval '2 hours'),
  ('40000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-00000000000a', 'completed', 'Three days ago', date_trunc('hour', now()) - interval '3 days', date_trunc('hour', now()) - interval '3 days' + interval '3 hours'),
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'published', 'Upcoming', now() + interval '2 days', now() + interval '2 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000b', 'completed', 'B completed', now() - interval '1 day', now() - interval '1 day' + interval '1 hour');

insert into public.registrations (event_id, volunteer_id, attendance_status, hours) values
  ('40000000-0000-0000-0000-0000000000c1', '30000000-0000-0000-0000-0000000000a1', 'attended', null),
  ('40000000-0000-0000-0000-0000000000c1', '30000000-0000-0000-0000-0000000000a2', 'attended', 2.5),
  ('40000000-0000-0000-0000-0000000000c2', '30000000-0000-0000-0000-0000000000a1', 'attended', 1.5),
  ('40000000-0000-0000-0000-0000000000c2', '30000000-0000-0000-0000-0000000000a2', 'no_show', null),
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a3', null, null),
  ('40000000-0000-0000-0000-0000000000f1', '30000000-0000-0000-0000-0000000000b1', 'attended', null);

-- Last active ------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select results_eq($$ select right(volunteer_id::text, 2), last_active from public.volunteer_last_active() order by volunteer_id $$,
  $$ values ('a1', date_trunc('hour', now()) - interval '3 days'), ('a2', date_trunc('hour', now()) - interval '10 days'), ('a3', null) $$,
  'staff see when each volunteer last attended; a no-show does not count, and nothing attended is null');
select results_eq($$ select right(volunteer_id::text, 2) from public.volunteer_last_active(array['30000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000b1']::uuid[]) $$,
  $$ values ('a2') $$, 'asked for some volunteers, staff get those of their own organization only');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select is((select last_active from public.volunteer_last_active(array['30000000-0000-0000-0000-0000000000a1']::uuid[])),
  date_trunc('hour', now()) - interval '3 days', 'admins too');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is_empty($$ select * from public.volunteer_last_active() $$, 'a volunteer gets nothing, even for themselves');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select results_eq($$ select right(volunteer_id::text, 2), last_active is not null from public.volunteer_last_active() $$,
  $$ values ('b1', true) $$, 'another organization''s staff see only their own volunteers');

-- Total impact ----------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select results_eq($$ select attended_count, total_hours from public.event_impact('40000000-0000-0000-0000-0000000000c1') $$,
  $$ values (2, 4.50) $$, 'a volunteer sees an event''s attendees and hours: set hours, else the event''s length');
select results_eq($$ select attended_count, total_hours from public.event_impact('40000000-0000-0000-0000-0000000000c2') $$,
  $$ values (1, 1.50) $$, 'no-shows count for nothing');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';
select is_empty($$ select * from public.event_impact('40000000-0000-0000-0000-0000000000c1') $$,
  'nothing for an event the caller cannot see (a completed event they did not sign up for)');
select results_eq($$ select attended_count, total_hours from public.event_impact('40000000-0000-0000-0000-0000000000e1') $$,
  $$ values (0, 0::numeric) $$, 'an event nobody attended yet has zero');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select results_eq($$ select attended_count, total_hours from public.event_impact('40000000-0000-0000-0000-0000000000c1') $$,
  $$ values (2, 4.50) $$, 'staff see the same totals');
select is_empty($$ select * from public.event_impact('40000000-0000-0000-0000-0000000000f1') $$, 'but nothing for another organization''s event');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is_empty($$ select * from public.event_impact('40000000-0000-0000-0000-0000000000c1') $$, 'another organization gets nothing for ours');
select results_eq($$ select attended_count, total_hours from public.event_impact('40000000-0000-0000-0000-0000000000f1') $$,
  $$ values (1, 1.00) $$, 'and its own totals');

reset role;
select * from finish();
rollback;
