-- Event cover files: staff add, read and remove them in their organization's
-- folder; nobody else touches them through the API (the public URL serves them).
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin and a5 manager of org A, a1 approved volunteer of A, b0 admin of org B.

begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'event-covers';

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000b0', 'admin.b@example.com');

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Org A'),
  ('10000000-0000-0000-0000-00000000000b', 'Org B');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'manager'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000b0', '10000000-0000-0000-0000-00000000000b', 'admin');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1');
insert into public.applications (volunteer_id, status) values ('30000000-0000-0000-0000-0000000000a1', 'approved');

insert into storage.objects (bucket_id, name) values
  ('event-covers', '10000000-0000-0000-0000-00000000000a/old.png'),
  ('event-covers', '10000000-0000-0000-0000-00000000000b/theirs.png');

set local role authenticated;

-- Staff of the organization ----------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('event-covers', '10000000-0000-0000-0000-00000000000a/new.png') $$,
  'a manager uploads a cover into the organization''s folder');
select set_eq($$ select name from storage.objects where bucket_id = 'event-covers' $$,
  $$ values ('10000000-0000-0000-0000-00000000000a/old.png'), ('10000000-0000-0000-0000-00000000000a/new.png') $$,
  'a manager reads the organization''s covers, not another organization''s');
-- Storage removes with delete ... returning, which needs the select policy too.
select results_eq($$ delete from storage.objects where bucket_id = 'event-covers' and name = '10000000-0000-0000-0000-00000000000a/old.png' returning name $$,
  $$ values ('10000000-0000-0000-0000-00000000000a/old.png') $$, 'a manager removes a cover');
select is_empty($$ delete from storage.objects where bucket_id = 'event-covers' and name = '10000000-0000-0000-0000-00000000000b/theirs.png' returning 1 $$,
  'but not another organization''s');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select results_eq($$ delete from storage.objects where bucket_id = 'event-covers' and name = '10000000-0000-0000-0000-00000000000a/new.png' returning name $$,
  $$ values ('10000000-0000-0000-0000-00000000000a/new.png') $$, 'an admin removes one too');

-- Everyone else ------------------------------------------------------------------------------

reset role;
insert into storage.objects (bucket_id, name) values ('event-covers', '10000000-0000-0000-0000-00000000000a/kept.png');
set local role authenticated;

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is_empty($$ select 1 from storage.objects where bucket_id = 'event-covers' $$,
  'a volunteer reads no cover through the API (the public URL serves them)');
select is_empty($$ delete from storage.objects where bucket_id = 'event-covers' returning 1 $$, 'or removes one');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('event-covers', '10000000-0000-0000-0000-00000000000a/mine.png') $$,
  '42501', null, 'or uploads one');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select results_eq($$ select name from storage.objects where bucket_id = 'event-covers' $$,
  $$ values ('10000000-0000-0000-0000-00000000000b/theirs.png') $$, 'another organization''s admin reads only their own covers');
select is_empty($$ delete from storage.objects where bucket_id = 'event-covers' and name like '10000000-0000-0000-0000-00000000000a/%' returning 1 $$,
  'and cannot remove org A''s');

reset role;
select results_eq($$ select name from storage.objects where bucket_id = 'event-covers' order by name $$,
  $$ values ('10000000-0000-0000-0000-00000000000a/kept.png'), ('10000000-0000-0000-0000-00000000000b/theirs.png') $$,
  'only the removals staff were allowed happened');

select * from finish();
rollback;
