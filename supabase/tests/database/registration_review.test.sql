-- Signups that wait for staff: approval-required events and waitlists, plus
-- hours and the other fields added with them.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a1 a2 a3 approved volunteers.
-- Events: f1 open, f2 requires approval, f3 capacity 1 with a waitlist,
-- f4 capacity 1 without one, f5 started (for attendance and hours).

begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

delete from public.organizations;

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a2', 'two.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a3', 'three.a@example.com');

insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Org A');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'volunteer');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2'),
  ('30000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a3');

insert into public.applications (volunteer_id, status) values
  ('30000000-0000-0000-0000-0000000000a1', 'approved'),
  ('30000000-0000-0000-0000-0000000000a2', 'approved'),
  ('30000000-0000-0000-0000-0000000000a3', 'approved');

insert into public.events (id, organization_id, status, title, starts_at, ends_at, capacity, requires_approval, waitlist_enabled) values
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000a', 'published', 'Open', now() + interval '2 days', now() + interval '2 days 2 hours', null, false, false),
  ('40000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-00000000000a', 'published', 'Approval', now() + interval '2 days', now() + interval '2 days 2 hours', null, true, false),
  ('40000000-0000-0000-0000-0000000000f3', '10000000-0000-0000-0000-00000000000a', 'published', 'Waitlist', now() + interval '2 days', now() + interval '2 days 2 hours', 1, false, true),
  ('40000000-0000-0000-0000-0000000000f4', '10000000-0000-0000-0000-00000000000a', 'published', 'No waitlist', now() + interval '2 days', now() + interval '2 days 2 hours', 1, false, false),
  ('40000000-0000-0000-0000-0000000000f5', '10000000-0000-0000-0000-00000000000a', 'published', 'Started', now() - interval '1 hour', now() + interval '1 hour', null, false, false);

insert into public.registrations (id, event_id, volunteer_id, status) values
  ('50000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-0000000000f5', '30000000-0000-0000-0000-0000000000a1', 'registered'),
  ('50000000-0000-0000-0000-000000000052', '40000000-0000-0000-0000-0000000000f5', '30000000-0000-0000-0000-0000000000a2', 'registered');

-- Volunteer one ---------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select lives_ok($$ insert into public.registrations (event_id, volunteer_id, status) values
  ('40000000-0000-0000-0000-0000000000f1', '30000000-0000-0000-0000-0000000000a1', 'registered') $$,
  'a volunteer registers for an open event');
select is((select status::text from public.registrations where event_id = '40000000-0000-0000-0000-0000000000f1' and volunteer_id = '30000000-0000-0000-0000-0000000000a1'), 'registered',
  'an open event with room registers them straight away');

select lives_ok($$ insert into public.registrations (event_id, volunteer_id, status) values
  ('40000000-0000-0000-0000-0000000000f2', '30000000-0000-0000-0000-0000000000a1', 'registered') $$,
  'a volunteer signs up for an event that requires approval');
select is((select status::text from public.registrations where event_id = '40000000-0000-0000-0000-0000000000f2' and volunteer_id = '30000000-0000-0000-0000-0000000000a1'), 'pending',
  'that signup waits for staff');
select throws_ok($$ update public.registrations set status = 'registered' where event_id = '40000000-0000-0000-0000-0000000000f2' and volunteer_id = '30000000-0000-0000-0000-0000000000a1' $$,
  '42501', 'Only staff can accept a registration', 'a volunteer cannot accept their own signup');
select throws_ok($$ update public.registrations set status = 'rejected' where event_id = '40000000-0000-0000-0000-0000000000f2' and volunteer_id = '30000000-0000-0000-0000-0000000000a1' $$,
  '42501', 'Only staff can reject a registration', 'a volunteer cannot mark a signup rejected');

select lives_ok($$ insert into public.registrations (event_id, volunteer_id, status) values
  ('40000000-0000-0000-0000-0000000000f3', '30000000-0000-0000-0000-0000000000a1', 'registered') $$,
  'the first volunteer takes the only spot of a waitlist event');
select is((select status::text from public.registrations where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a1'), 'registered',
  'and is registered');
select lives_ok($$ insert into public.registrations (event_id, volunteer_id, status) values
  ('40000000-0000-0000-0000-0000000000f4', '30000000-0000-0000-0000-0000000000a1', 'registered') $$,
  'the first volunteer takes the only spot of an event without a waitlist');
select throws_ok($$ update public.registrations set hours = 9 where id = '50000000-0000-0000-0000-000000000051' $$,
  '42501', null, 'a volunteer cannot set their own hours');

-- Volunteer two ---------------------------------------------------------------
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select lives_ok($$ insert into public.registrations (event_id, volunteer_id, status) values
  ('40000000-0000-0000-0000-0000000000f3', '30000000-0000-0000-0000-0000000000a2', 'registered') $$,
  'a volunteer can still sign up when a waitlist event is full');
select is((select status::text from public.registrations where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a2'), 'pending',
  'and waits instead of being refused');
select throws_ok($$ insert into public.registrations (event_id, volunteer_id, status) values
  ('40000000-0000-0000-0000-0000000000f4', '30000000-0000-0000-0000-0000000000a2', 'registered') $$,
  '23514', 'This event is full', 'a full event without a waitlist still refuses');
select lives_ok($$ update public.registrations set status = 'cancelled' where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  'a volunteer can leave the queue');
select lives_ok($$ update public.registrations set status = 'registered' where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  'and ask again');
select is((select status::text from public.registrations where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a2'), 'pending',
  'asking again while the event is full puts them back in the queue');

-- Staff -----------------------------------------------------------------------
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';

select is((select pending_count from (select e.pending_count from public.events e where e.id = '40000000-0000-0000-0000-0000000000f3') c), 1,
  'staff see how many signups are waiting');
select throws_ok($$ update public.registrations set status = 'registered' where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  '23514', 'This event is full', 'accepting from the queue must fit the capacity');
select lives_ok($$ update public.registrations set status = 'registered' where event_id = '40000000-0000-0000-0000-0000000000f2' and volunteer_id = '30000000-0000-0000-0000-0000000000a1' $$,
  'staff accept a signup that was waiting for approval');
select is((select reviewed_by from public.registrations where event_id = '40000000-0000-0000-0000-0000000000f2' and volunteer_id = '30000000-0000-0000-0000-0000000000a1'),
  '20000000-0000-0000-0000-0000000000a0'::uuid, 'the review records who decided');
select lives_ok($$ update public.registrations set status = 'rejected' where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  'staff reject a waiting signup');
select throws_ok($$ update public.registrations set attendance_status = 'attended' where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  '55000', null, 'a signup that holds no spot cannot have attendance');
select lives_ok($$ update public.registrations set attendance_status = 'attended', hours = 1.5 where id = '50000000-0000-0000-0000-000000000051' $$,
  'staff record attendance with their own hours');
select throws_ok($$ update public.registrations set attendance_status = 'no_show', hours = 2 where id = '50000000-0000-0000-0000-000000000052' $$,
  '23514', null, 'only someone who attended has hours');
select throws_ok($$ update public.events set cover_image_path = 'elsewhere/cover.png' where id = '40000000-0000-0000-0000-0000000000f1' $$,
  '23514', null, 'a cover image must sit in the organization''s own folder');

-- The rejected volunteer --------------------------------------------------------
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select throws_ok($$ update public.registrations set status = 'registered' where event_id = '40000000-0000-0000-0000-0000000000f3' and volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  '42501', 'A rejected registration cannot be changed', 'a rejected volunteer cannot reopen the signup');
reset role;
select is((select count(*) from public.registrations where status <> 'registered' and attendance_status is not null), 0::bigint,
  'no signup without a spot has attendance');

select * from finish();
rollback;
