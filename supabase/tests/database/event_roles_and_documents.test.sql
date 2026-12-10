-- Event roles (with their own spots) and documents attached to events.
-- Run: npx supabase test db. Rolls back.
-- Users: a5 manager, a1 a2 a3 approved volunteers, a4 pending volunteer, b0 admin of org B.
-- Events: e1 and e3 published in A, e2 draft in A, f1 published in B.
-- Roles (prefix a): 01 Driver (1 spot) and 02 Greeter (no limit) on e1, 03 Cook on e3, 09 on draft e2.

begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'event-documents';

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a2', 'two.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a3', 'three.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a4', 'pending.a@example.com'),
  ('20000000-0000-0000-0000-0000000000b0', 'admin.b@example.com');

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Org A'),
  ('10000000-0000-0000-0000-00000000000b', 'Org B');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'manager'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000b0', '10000000-0000-0000-0000-00000000000b', 'admin');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2'),
  ('30000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a3'),
  ('30000000-0000-0000-0000-0000000000a4', '20000000-0000-0000-0000-0000000000a4');
insert into public.applications (volunteer_id, status) values
  ('30000000-0000-0000-0000-0000000000a1', 'approved'),
  ('30000000-0000-0000-0000-0000000000a2', 'approved'),
  ('30000000-0000-0000-0000-0000000000a3', 'approved'),
  ('30000000-0000-0000-0000-0000000000a4', 'pending');

insert into public.events (id, organization_id, status, title, starts_at, ends_at) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'published', 'A published', now() + interval '2 days', now() + interval '2 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-00000000000a', 'draft', 'A draft', now() + interval '3 days', now() + interval '3 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000e3', '10000000-0000-0000-0000-00000000000a', 'published', 'A other', now() + interval '4 days', now() + interval '4 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000b', 'published', 'B published', now() + interval '2 days', now() + interval '2 days 2 hours');

insert into public.event_roles (id, event_id, name) values
  ('a0000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-0000000000e3', 'Cook'),
  ('a0000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-0000000000e2', 'Draft role');

-- Roles: staff ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select lives_ok($$ insert into public.event_roles (event_id, name, spots, position) values
  ('40000000-0000-0000-0000-0000000000e1', 'Driver', 1, 0), ('40000000-0000-0000-0000-0000000000e1', 'Greeter', null, 1) $$,
  'a manager adds roles to an event');
select throws_ok($$ insert into public.event_roles (event_id, name) values ('40000000-0000-0000-0000-0000000000e1', 'Driver') $$,
  '23505', null, 'role names are unique within an event');
select throws_ok($$ insert into public.event_roles (event_id, name) values ('40000000-0000-0000-0000-0000000000e1', E' \n') $$,
  '23514', null, 'a role needs a name');
select throws_ok($$ insert into public.event_roles (event_id, name, spots) values ('40000000-0000-0000-0000-0000000000e1', 'Nobody', 0) $$,
  '23514', null, 'a role with a limit has at least one spot');
select throws_ok($$ insert into public.event_roles (event_id, name) values ('40000000-0000-0000-0000-0000000000f1', 'x') $$,
  '42501', null, 'a manager cannot add roles to another organization''s event');

reset role;
update public.event_roles set id = case name when 'Driver' then 'a0000000-0000-0000-0000-000000000001'::uuid else 'a0000000-0000-0000-0000-000000000002'::uuid end
  where event_id = '40000000-0000-0000-0000-0000000000e1';
set local role authenticated;

-- Roles: volunteers -------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select set_eq($$ select name from public.event_roles $$, $$ values ('Driver'), ('Greeter'), ('Cook') $$,
  'a volunteer reads the roles of events they can see, not a draft''s');
select throws_ok($$ insert into public.event_roles (event_id, name) values ('40000000-0000-0000-0000-0000000000e1', 'Me') $$,
  '42501', null, 'a volunteer cannot add a role');
select lives_ok($$ insert into public.registrations (event_id, volunteer_id, role_id) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000001') $$,
  'a volunteer signs up for a role');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select throws_ok($$ insert into public.registrations (event_id, volunteer_id, role_id) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000001') $$,
  '23514', 'This role is full', 'a role takes no more than its spots');
select throws_ok($$ insert into public.registrations (event_id, volunteer_id, role_id) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000003') $$,
  '23503', null, 'a signup cannot take another event''s role');
select lives_ok($$ insert into public.registrations (event_id, volunteer_id, role_id) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000002') $$,
  'another role still has room');
select throws_ok($$ update public.registrations set role_id = 'a0000000-0000-0000-0000-000000000001' where volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  '42501', 'Volunteers can only change the status of their registration', 'a volunteer cannot switch roles afterwards');
select results_eq($$ select name, r.role_registration_count from public.event_roles r where event_id = '40000000-0000-0000-0000-0000000000e1' order by position $$,
  $$ values ('Driver', 1), ('Greeter', 1) $$, 'members see how many spots each role has taken');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ update public.registrations set status = 'cancelled' where volunteer_id = '30000000-0000-0000-0000-0000000000a1' $$,
  'a volunteer gives up their role');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';
select lives_ok($$ insert into public.registrations (event_id, volunteer_id, role_id) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000001') $$,
  'and someone else takes it');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select throws_ok($$ update public.registrations set status = 'registered' where volunteer_id = '30000000-0000-0000-0000-0000000000a1' $$,
  '23514', 'This role is full', 'signing up again into a full role is refused');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select throws_ok($$ update public.registrations set role_id = 'a0000000-0000-0000-0000-000000000001' where volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  '23514', 'This role is full', 'staff cannot overfill a role either');
select lives_ok($$ update public.event_roles set spots = 2 where id = 'a0000000-0000-0000-0000-000000000001' $$, 'staff add a spot');
select lives_ok($$ update public.registrations set role_id = 'a0000000-0000-0000-0000-000000000001' where volunteer_id = '30000000-0000-0000-0000-0000000000a2' $$,
  'and move someone into the role');
select lives_ok($$ delete from public.event_roles where id = 'a0000000-0000-0000-0000-000000000001' $$, 'staff delete a role');
select results_eq($$ select count(*), count(role_id) from public.registrations where event_id = '40000000-0000-0000-0000-0000000000e1' and status = 'registered' $$,
  $$ values (2::bigint, 0::bigint) $$, 'its signups stay registered, with no role');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is_empty($$ select 1 from public.event_roles $$, 'another organization reads none of the roles');
select is(public.role_registration_count(jsonb_populate_record(null::public.event_roles, '{"id": "a0000000-0000-0000-0000-000000000002"}')), null,
  'or their counts');

-- Documents ----------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select lives_ok($$ insert into storage.objects (bucket_id, name) values
  ('event-documents', '10000000-0000-0000-0000-00000000000a/parking.pdf'), ('event-documents', '10000000-0000-0000-0000-00000000000a/draft.pdf') $$,
  'a manager uploads documents into the organization''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('event-documents', '10000000-0000-0000-0000-00000000000b/x.pdf') $$,
  '42501', null, 'not into another organization''s');
select results_eq($$ insert into public.event_documents (event_id, organization_id, title, storage_path, file_size) values
    ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'Parking map', '10000000-0000-0000-0000-00000000000a/parking.pdf', 240000)
    returning uploaded_by $$,
  $$ values ('20000000-0000-0000-0000-0000000000a5'::uuid) $$, 'a manager attaches a document; the database records who');
select lives_ok($$ insert into public.event_documents (event_id, organization_id, title, storage_path) values
  ('40000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-00000000000a', 'Draft notes', '10000000-0000-0000-0000-00000000000a/draft.pdf') $$,
  'and one to a draft');
select throws_ok($$ insert into public.event_documents (event_id, organization_id, title, storage_path) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'x', 'elsewhere/x.pdf') $$,
  '23514', null, 'a document sits in the organization''s folder');
select throws_ok($$ insert into public.event_documents (event_id, organization_id, title, storage_path) values
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000b', 'x', '10000000-0000-0000-0000-00000000000b/x.pdf') $$,
  '42501', null, 'a manager cannot attach to another organization''s event');
select throws_ok($$ insert into public.event_documents (event_id, organization_id, title, storage_path, file_size) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'Big', '10000000-0000-0000-0000-00000000000a/big.pdf', 10485761) $$,
  '23514', null, 'a document is at most 10 MB');
select results_eq($$ update public.event_documents set title = 'Parking and transit' where title = 'Parking map' returning title $$,
  $$ values ('Parking and transit') $$, 'a manager renames a document');
select throws_ok($$ update public.event_documents set storage_path = '10000000-0000-0000-0000-00000000000a/other.pdf' $$,
  '42501', null, 'but cannot point it at another file');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select results_eq($$ select title from public.event_documents $$, $$ values ('Parking and transit') $$,
  'an approved volunteer reads the documents of events they can see, not a draft''s');
select results_eq($$ select name from storage.objects where bucket_id = 'event-documents' $$, $$ values ('10000000-0000-0000-0000-00000000000a/parking.pdf') $$,
  'and opens only those files');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('event-documents', '10000000-0000-0000-0000-00000000000a/mine.pdf') $$,
  '42501', null, 'a volunteer cannot upload documents');
select throws_ok($$ insert into public.event_documents (event_id, organization_id, title, storage_path) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'x', '10000000-0000-0000-0000-00000000000a/x.pdf') $$,
  '42501', null, 'or attach them');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';
select is_empty($$ select 1 from public.event_documents $$, 'a pending volunteer reads none');
select is_empty($$ select 1 from storage.objects where bucket_id = 'event-documents' $$, 'and opens no files');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is_empty($$ select 1 from public.event_documents $$, 'another organization reads none');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select isnt_empty($$ delete from storage.objects where bucket_id = 'event-documents' and name = '10000000-0000-0000-0000-00000000000a/draft.pdf' returning 1 $$,
  'staff remove a file');

reset role;
select * from finish();
rollback;
