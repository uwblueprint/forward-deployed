-- An event's capacity can't be lowered below the volunteers already registered.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a5 manager, a1 to a4 approved volunteers.
-- Events: e1 capacity 5 with 3 registered and 1 pending; e2 no limit with
-- 2 registered and 1 cancelled; e3 over its capacity from before this rule.

begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

delete from public.organizations;

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a2', 'two.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a3', 'three.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a4', 'four.a@example.com');

insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Org A');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'manager'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', 'volunteer');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2'),
  ('30000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a3'),
  ('30000000-0000-0000-0000-0000000000a4', '20000000-0000-0000-0000-0000000000a4');
insert into public.applications (volunteer_id, status)
  select id, 'approved' from public.volunteers;

insert into public.events (id, organization_id, status, title, starts_at, ends_at, capacity) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'published', 'Five spots', now() + interval '2 days', now() + interval '2 days 2 hours', 5),
  ('40000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-00000000000a', 'published', 'No limit', now() + interval '2 days', now() + interval '2 days 2 hours', null),
  ('40000000-0000-0000-0000-0000000000e3', '10000000-0000-0000-0000-00000000000a', 'published', 'Over from before', now() + interval '2 days', now() + interval '2 days 2 hours', null);

insert into public.registrations (event_id, volunteer_id, status) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a1', 'registered'),
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a2', 'registered'),
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a3', 'registered'),
  ('40000000-0000-0000-0000-0000000000e2', '30000000-0000-0000-0000-0000000000a1', 'registered'),
  ('40000000-0000-0000-0000-0000000000e2', '30000000-0000-0000-0000-0000000000a2', 'registered'),
  ('40000000-0000-0000-0000-0000000000e2', '30000000-0000-0000-0000-0000000000a3', 'cancelled'),
  ('40000000-0000-0000-0000-0000000000e3', '30000000-0000-0000-0000-0000000000a1', 'registered'),
  ('40000000-0000-0000-0000-0000000000e3', '30000000-0000-0000-0000-0000000000a2', 'registered');
-- A sign-up waiting for review holds no spot.
update public.events set requires_approval = true where id = '40000000-0000-0000-0000-0000000000e1';
insert into public.registrations (event_id, volunteer_id, status) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a4', 'pending');
-- An event already over its capacity can only come from before this rule; replica mode stands in for that.
set local session_replication_role = replica;
update public.events set capacity = 1 where id = '40000000-0000-0000-0000-0000000000e3';
set local session_replication_role = origin;

create function pg_temp.capacity(target uuid) returns integer language sql as $$
  select capacity from public.events where id = target
$$;

-- Staff ------------------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select throws_ok($$ update public.events set capacity = 2 where id = '40000000-0000-0000-0000-0000000000e1' $$,
  '23514', 'Capacity can''t be lower than the 3 volunteers already registered', 'an admin cannot lower capacity below the registered volunteers');
select lives_ok($$ update public.events set capacity = 3 where id = '40000000-0000-0000-0000-0000000000e1' $$,
  'down to exactly the registered count is fine; a pending sign-up doesn''t count');
select lives_ok($$ update public.events set capacity = 10 where id = '40000000-0000-0000-0000-0000000000e1' $$, 'raising it is fine');
select lives_ok($$ update public.events set capacity = null where id = '40000000-0000-0000-0000-0000000000e1' $$, 'and so is removing the limit');
select throws_ok($$ update public.events set capacity = 1 where id = '40000000-0000-0000-0000-0000000000e2' $$,
  '23514', 'Capacity can''t be lower than the 2 volunteers already registered', 'setting a limit where there was none counts as lowering');
select lives_ok($$ update public.events set capacity = 2 where id = '40000000-0000-0000-0000-0000000000e2' $$,
  'a limit that fits everyone is fine; a cancelled sign-up doesn''t count');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select throws_ok($$ update public.events set capacity = 1 where id = '40000000-0000-0000-0000-0000000000e2' $$,
  '23514', null, 'a manager is refused too');
select throws_ok($$ update public.events set capacity = 1, title = 'Renamed' where id = '40000000-0000-0000-0000-0000000000e2' $$,
  '23514', null, 'even with other fields in the same save');
reset role;
select is(pg_temp.capacity('40000000-0000-0000-0000-0000000000e2') || ' ' || (select title from public.events where id = '40000000-0000-0000-0000-0000000000e2'),
  '2 No limit', 'a refused save changes nothing');

-- An event already over its capacity ------------------------------------------------------------

set local role authenticated;
select lives_ok($$ update public.events set capacity = 1, title = 'Over, renamed' where id = '40000000-0000-0000-0000-0000000000e3' $$,
  'an event already over its capacity can still be saved with the same capacity');
select lives_ok($$ update public.events set capacity = 2 where id = '40000000-0000-0000-0000-0000000000e3' $$, 'or a higher one');
select throws_ok($$ update public.events set capacity = 1 where id = '40000000-0000-0000-0000-0000000000e3' $$,
  '23514', null, 'but not lowered back');
reset role;

-- Everyone else -----------------------------------------------------------------------------------

select throws_ok($$ update public.events set capacity = 1 where id = '40000000-0000-0000-0000-0000000000e1' $$,
  '23514', 'Capacity can''t be lower than the 3 volunteers already registered', 'server-side writes are refused too');
set local role service_role;
select throws_ok($$ update public.events set capacity = 1 where id = '40000000-0000-0000-0000-0000000000e1' $$,
  '23514', null, 'and so is the secret key');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is_empty($$ update public.events set capacity = 1 where id = '40000000-0000-0000-0000-0000000000e1' returning id $$,
  'a volunteer still cannot change capacity at all');
reset role;
select is(pg_temp.capacity('40000000-0000-0000-0000-0000000000e1'), null, 'e1 still has no limit');

select * from finish();
rollback;
