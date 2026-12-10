-- Internal notes as a thread: admin-only entries on an application, never on one's own.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 and a9 admins, a5 manager, a1 applicant, b0 admin of org B.
-- Applications: 6a1 by a1, 6a0 by admin a0 (applying as a volunteer), 6b1 in org B.

begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a9', 'admin2.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000b0', 'admin.b@example.com'),
  ('20000000-0000-0000-0000-0000000000b1', 'one.b@example.com');

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Org A'),
  ('10000000-0000-0000-0000-00000000000b', 'Org B');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a9', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'manager'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000b0', '10000000-0000-0000-0000-00000000000b', 'admin'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'volunteer');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('30000000-0000-0000-0000-0000000000a0', '20000000-0000-0000-0000-0000000000a0'),
  ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1');
insert into public.applications (id, volunteer_id) values
  ('60000000-0000-0000-0000-0000000006a1', '30000000-0000-0000-0000-0000000000a1'),
  ('60000000-0000-0000-0000-0000000006a0', '30000000-0000-0000-0000-0000000000a0'),
  ('60000000-0000-0000-0000-0000000006b1', '30000000-0000-0000-0000-0000000000b1');
insert into public.application_note_entries (application_id, body) values ('60000000-0000-0000-0000-0000000006b1', 'Org B note.');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select results_eq($$ insert into public.application_note_entries (application_id, body) values ('60000000-0000-0000-0000-0000000006a1', 'Called references.') returning author_id $$,
  $$ values ('20000000-0000-0000-0000-0000000000a0'::uuid) $$, 'an admin adds a note; the database records who');
select throws_ok($$ insert into public.application_note_entries (application_id, body) values ('60000000-0000-0000-0000-0000000006a1', E' \n') $$,
  '23514', null, 'a note is not blank');
select throws_ok($$ insert into public.application_note_entries (application_id, body) values ('60000000-0000-0000-0000-0000000006a0', 'About me') $$,
  '42501', null, 'nobody notes their own application');
select throws_ok($$ insert into public.application_note_entries (application_id, body) values ('60000000-0000-0000-0000-0000000006b1', 'x') $$,
  '42501', null, 'or another organization''s');
select throws_ok($$ update public.application_note_entries set body = 'edited' $$, '42501', null, 'a note cannot be edited');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a9", "role": "authenticated"}';
select lives_ok($$ insert into public.application_note_entries (application_id, body) values ('60000000-0000-0000-0000-0000000006a1', 'Interview booked.') $$,
  'another admin adds to the thread');
select results_eq($$ select body from public.application_note_entries order by created_at, body $$,
  $$ values ('Called references.'), ('Interview booked.') $$, 'admins read the whole thread, and only their organization''s');
select is_empty($$ delete from public.application_note_entries where body = 'Called references.' returning id $$,
  'an admin cannot delete someone else''s note');
select isnt_empty($$ delete from public.application_note_entries where body = 'Interview booked.' returning id $$,
  'but can delete their own');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select is_empty($$ select 1 from public.application_note_entries $$, 'managers read no notes');
select throws_ok($$ insert into public.application_note_entries (application_id, body) values ('60000000-0000-0000-0000-0000000006a1', 'x') $$,
  '42501', null, 'or write them');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is_empty($$ select 1 from public.application_note_entries $$, 'the applicant reads none');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select results_eq($$ select body from public.application_note_entries $$, $$ values ('Org B note.') $$, 'another organization reads only its own');

reset role;
select * from finish();
rollback;
