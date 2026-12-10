-- Per-event registration questions, file answers and the registration-files bucket.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a5 manager, a1 and a2 approved volunteers, b0 admin of org B.
-- Events: e1 published in A, e2 draft in A, f1 published in B.
-- Questions: 70 application and 71 registration (organization-wide, A), 7f registration in B.

begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;
-- Deleting stored files with SQL is refused unless a transaction asks for it.
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'registration-files';

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a2', 'two.a@example.com'),
  ('20000000-0000-0000-0000-0000000000b0', 'admin.b@example.com');

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Org A'),
  ('10000000-0000-0000-0000-00000000000b', 'Org B');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'manager'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000b0', '10000000-0000-0000-0000-00000000000b', 'admin');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2');
insert into public.applications (volunteer_id, status) values
  ('30000000-0000-0000-0000-0000000000a1', 'approved'),
  ('30000000-0000-0000-0000-0000000000a2', 'approved');

insert into public.events (id, organization_id, status, title, starts_at, ends_at) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'published', 'A published', now() + interval '2 days', now() + interval '2 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-00000000000a', 'draft', 'A draft', now() + interval '3 days', now() + interval '3 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000b', 'published', 'B published', now() + interval '2 days', now() + interval '2 days 2 hours');

insert into public.custom_fields (id, organization_id, entity_type, field_name, field_type, required, position) values
  ('70000000-0000-0000-0000-000000000070', '10000000-0000-0000-0000-00000000000a', 'application', 'Why us?', 'text', false, 0),
  ('70000000-0000-0000-0000-000000000071', '10000000-0000-0000-0000-00000000000a', 'registration', 'Dietary needs', 'text', false, 0),
  ('70000000-0000-0000-0000-00000000007f', '10000000-0000-0000-0000-00000000000b', 'registration', 'Org B question', 'text', false, 0);

-- Shape -------------------------------------------------------------------------

select throws_ok($$ insert into public.custom_fields (organization_id, event_id, entity_type, field_name, field_type) values
  ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000e1', 'application', 'x', 'text') $$,
  '23514', null, 'an event''s question is always a registration question');
select throws_ok($$ insert into public.custom_fields (organization_id, entity_type, field_name, field_type) values
  ('10000000-0000-0000-0000-00000000000a', 'application', 'Upload', 'file') $$,
  '23514', null, 'applications have no file questions');
select throws_ok($$ insert into public.custom_fields (organization_id, event_id, entity_type, field_name, field_type) values
  ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000f1', 'registration', 'x', 'text') $$,
  '23503', null, 'a question cannot name another organization''s event, even server-side');
select throws_ok($$ insert into public.custom_fields (organization_id, event_id, entity_type, field_name, field_type, options) values
  ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000e1', 'registration', 'x', 'file', '["a"]') $$,
  '23514', null, 'a file question has no options');
select throws_ok(format($f$ insert into public.custom_fields (organization_id, entity_type, field_name, field_type) values
  ('10000000-0000-0000-0000-00000000000a', 'registration', %L, 'text') $f$, repeat('x', 501)),
  '23514', null, 'a question over 500 characters is refused');
select results_eq($$ select file_size_limit, allowed_mime_types from storage.buckets where id = 'registration-files' $$,
  $$ values (5242880::bigint, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']) $$, 'uploaded answers are PDFs or images up to 5 MB');

-- The manager writes an event's questions ----------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select lives_ok($$ insert into public.custom_fields (organization_id, event_id, entity_type, field_name, field_type, required, options, position) values
  ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000e1', 'registration', 'T-shirt', 'select', false, '["S", "M"]', 1) $$,
  'a manager adds an event question');
select lives_ok($$ insert into public.custom_fields (organization_id, event_id, entity_type, field_name, field_type, required, position) values
  ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000e1', 'registration', 'Signed form', 'file', true, 0) $$,
  'a manager adds a file question to an event');
select lives_ok($$ insert into public.custom_fields (organization_id, event_id, entity_type, field_name, field_type, position) values
  ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000e2', 'registration', 'Draft question', 'text', 0) $$,
  'a manager adds a question to a draft event');

-- Fixed ids for the rest of the file (ids aren't writable through the API).
reset role;
update public.custom_fields set id = case field_name
    when 'T-shirt' then '70000000-0000-0000-0000-0000000000e3'::uuid
    when 'Signed form' then '70000000-0000-0000-0000-0000000000e1'::uuid
    else '70000000-0000-0000-0000-0000000000e2'::uuid end
  where event_id is not null;
set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select throws_ok($$ insert into public.custom_fields (organization_id, entity_type, field_name, field_type) values
  ('10000000-0000-0000-0000-00000000000a', 'registration', 'x', 'text') $$,
  '42501', null, 'a manager cannot add an organization-wide question');
select throws_ok($$ insert into public.custom_fields (organization_id, entity_type, field_name, field_type) values
  ('10000000-0000-0000-0000-00000000000a', 'application', 'x', 'text') $$,
  '42501', null, 'a manager cannot add an application question');
select throws_ok($$ insert into public.custom_fields (organization_id, event_id, entity_type, field_name, field_type) values
  ('10000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-0000000000f1', 'registration', 'x', 'text') $$,
  '42501', null, 'a manager cannot add a question to another organization''s event');
select results_eq($$ update public.custom_fields set field_name = 'Signed consent form' where id = '70000000-0000-0000-0000-0000000000e1' returning field_name $$,
  $$ values ('Signed consent form') $$, 'a manager edits an event question');
select is_empty($$ update public.custom_fields set field_name = 'x' where id = '70000000-0000-0000-0000-000000000071' returning id $$,
  'a manager cannot edit an organization-wide question');
select is_empty($$ delete from public.custom_fields where id = '70000000-0000-0000-0000-000000000070' returning id $$,
  'a manager cannot delete an application question');
select throws_ok($$ update public.custom_fields set event_id = null where id = '70000000-0000-0000-0000-0000000000e3' $$,
  '42501', null, 'a question cannot be moved off its event');

select throws_ok($$ select public.reorder_custom_fields('registration', array['70000000-0000-0000-0000-000000000071']::uuid[]) $$,
  '42501', null, 'a manager still cannot reorder the organization''s questions');
select lives_ok($$ select public.reorder_custom_fields('registration', array['70000000-0000-0000-0000-0000000000e3', '70000000-0000-0000-0000-0000000000e1']::uuid[], '40000000-0000-0000-0000-0000000000e1') $$,
  'a manager reorders an event''s questions');
select results_eq($$ select right(id::text, 2) from public.custom_fields where event_id = '40000000-0000-0000-0000-0000000000e1' order by position $$,
  $$ values ('e3'), ('e1') $$, 'in the given order');
select throws_ok($$ select public.reorder_custom_fields('registration', array['70000000-0000-0000-0000-00000000007f']::uuid[], '40000000-0000-0000-0000-0000000000f1') $$,
  '42501', null, 'nor another organization''s event questions');
select lives_ok($$ select public.reorder_custom_fields('registration', array['70000000-0000-0000-0000-0000000000e1', '70000000-0000-0000-0000-0000000000e3']::uuid[], '40000000-0000-0000-0000-0000000000e1') $$,
  'and puts them back');

-- The admin ------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select lives_ok($$ select public.reorder_custom_fields('registration', array['70000000-0000-0000-0000-000000000071']::uuid[]) $$,
  'reordering the organization''s questions leaves event questions out');

-- Who reads them ----------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select set_eq($$ select right(id::text, 2) from public.custom_fields $$,
  $$ values ('70'), ('71'), ('e1'), ('e3') $$, 'a volunteer reads the organization''s questions and those of events they can see, not a draft''s');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select results_eq($$ select right(id::text, 2) from public.custom_fields $$,
  $$ values ('7f') $$, 'another organization reads none of them');

-- Answering --------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('registration-files', '30000000-0000-0000-0000-0000000000a1/form.pdf') $$,
  'a volunteer uploads an answer into their own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('registration-files', '30000000-0000-0000-0000-0000000000a2/form.pdf') $$,
  '42501', null, 'but not into someone else''s');
select throws_ok($$ insert into public.registrations (event_id, volunteer_id, custom_responses) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a1', '{}') $$,
  '22023', 'Signed consent form is required', 'an event''s required question must be answered');
select throws_ok($$ insert into public.registrations (event_id, volunteer_id, custom_responses) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a1', '{"70000000-0000-0000-0000-0000000000e1": "30000000-0000-0000-0000-0000000000a2/form.pdf"}') $$,
  '22023', 'Signed consent form has an invalid value', 'a file answer cannot point into someone else''s folder');
select throws_ok($$ insert into public.registrations (event_id, volunteer_id, custom_responses) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a1', '{"70000000-0000-0000-0000-0000000000e1": "30000000-0000-0000-0000-0000000000a1/sub/form.pdf"}') $$,
  '22023', 'Signed consent form has an invalid value', 'or into a subfolder');
select lives_ok($$ insert into public.registrations (event_id, volunteer_id, custom_responses) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a1',
   '{"70000000-0000-0000-0000-0000000000e1": "30000000-0000-0000-0000-0000000000a1/form.pdf", "70000000-0000-0000-0000-000000000071": "Vegan",
     "70000000-0000-0000-0000-0000000000e2": "another event''s answer"}') $$,
  'a volunteer registers with a file from their own folder');
select results_eq($$ select custom_responses, jsonb_path_query_array(questions, '$[*].field_name') from public.registrations where volunteer_id = '30000000-0000-0000-0000-0000000000a1' $$,
  $$ values ('{"70000000-0000-0000-0000-0000000000e1": "30000000-0000-0000-0000-0000000000a1/form.pdf", "70000000-0000-0000-0000-000000000071": "Vegan"}'::jsonb,
             '["Dietary needs", "Signed consent form", "T-shirt"]'::jsonb) $$,
  'the snapshot holds the organization''s questions, then the event''s; another event''s answer is dropped');

select is_empty($$ delete from storage.objects where bucket_id = 'registration-files' and name = '30000000-0000-0000-0000-0000000000a1/form.pdf' returning 1 $$,
  'a file a registration names cannot be removed');
select is_empty($$ update storage.objects set name = '30000000-0000-0000-0000-0000000000a1/other.pdf' where bucket_id = 'registration-files' returning 1 $$,
  'or overwritten or moved');
insert into storage.objects (bucket_id, name) values ('registration-files', '30000000-0000-0000-0000-0000000000a1/spare.pdf');
select isnt_empty($$ delete from storage.objects where bucket_id = 'registration-files' and name = '30000000-0000-0000-0000-0000000000a1/spare.pdf' returning 1 $$,
  'a file no registration names can be removed');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select is_empty($$ select 1 from storage.objects where bucket_id = 'registration-files' $$, 'another volunteer cannot read it');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select isnt_empty($$ select 1 from storage.objects where bucket_id = 'registration-files' and name = '30000000-0000-0000-0000-0000000000a1/form.pdf' $$,
  'staff of the organization read it');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is_empty($$ select 1 from storage.objects where bucket_id = 'registration-files' $$, 'staff of another organization cannot');

reset role;
delete from storage.objects where bucket_id = 'registration-files' and name = '30000000-0000-0000-0000-0000000000a1/form.pdf';
set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('registration-files', '30000000-0000-0000-0000-0000000000a1/form.pdf') $$,
  '42501', null, 'nothing can be uploaded at a path a registration already names');

-- Deleting the event ------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select lives_ok($$ delete from public.events where id = '40000000-0000-0000-0000-0000000000e2' $$, 'staff delete a draft nobody signed up for');
reset role;
select is_empty($$ select 1 from public.custom_fields where id = '70000000-0000-0000-0000-0000000000e2' $$, 'its questions go with it');

select * from finish();
rollback;
