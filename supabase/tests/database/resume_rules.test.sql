-- A resume belongs to the application it was submitted with.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a1 and a2 volunteers who haven't applied, b0 admin of another organization.

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;
-- Deleting stored files with SQL is refused unless a transaction asks for it.
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'resumes';

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a2', 'two.a@example.com'),
  ('20000000-0000-0000-0000-0000000000b0', 'admin.b@example.com');

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Org A'),
  ('10000000-0000-0000-0000-00000000000b', 'Org B');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000b0', '10000000-0000-0000-0000-00000000000b', 'admin');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2');

select results_eq($$ select file_size_limit, allowed_mime_types from storage.buckets where id = 'resumes' $$,
  $$ values (5242880::bigint, array['application/pdf']) $$, 'the bucket takes PDFs up to 5 MB');

-- Uploading ----------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select lives_ok($$ insert into storage.objects (bucket_id, name) values ('resumes', '30000000-0000-0000-0000-0000000000a1/first.pdf') $$,
  'a volunteer uploads into their own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('resumes', '30000000-0000-0000-0000-0000000000a2/first.pdf') $$,
  '42501', null, 'a volunteer cannot upload into someone else''s folder');
select is_empty($$ update storage.objects set name = '30000000-0000-0000-0000-0000000000a1/renamed.pdf' where bucket_id = 'resumes' returning 1 $$,
  'an uploaded resume cannot be overwritten or moved');
select isnt_empty($$ delete from storage.objects where name = '30000000-0000-0000-0000-0000000000a1/first.pdf' returning 1 $$,
  'a resume that was never submitted can be removed');

-- Applying -----------------------------------------------------------------------

select throws_ok($$ insert into public.applications (volunteer_id, resume_path) values ('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a2/first.pdf') $$,
  '23514', null, 'an application cannot name a resume in someone else''s folder');
select throws_ok($$ insert into public.applications (volunteer_id, resume_path) values ('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1/x/first.pdf') $$,
  '23514', null, 'an application cannot name a resume in a subfolder');
select throws_ok($$ insert into public.applications (volunteer_id, resume_path) values ('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1/') $$,
  '23514', null, 'an application cannot name the folder itself');

insert into storage.objects (bucket_id, name) values ('resumes', '30000000-0000-0000-0000-0000000000a1/second.pdf');
select lives_ok($$ insert into public.applications (volunteer_id, resume_path) values ('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1/second.pdf') $$,
  'a volunteer applies with a resume from their own folder');

-- After submitting ---------------------------------------------------------------

select is_empty($$ delete from storage.objects where name = '30000000-0000-0000-0000-0000000000a1/second.pdf' returning 1 $$,
  'a submitted resume cannot be removed by the volunteer');

reset role;
delete from storage.objects where name = '30000000-0000-0000-0000-0000000000a1/second.pdf';
set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('resumes', '30000000-0000-0000-0000-0000000000a1/second.pdf') $$,
  '42501', null, 'nothing can be uploaded at a path an application already names');

-- Who can read it ------------------------------------------------------------------

reset role;
insert into storage.objects (bucket_id, name) values ('resumes', '30000000-0000-0000-0000-0000000000a1/second.pdf');
set local role authenticated;

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select isnt_empty($$ select 1 from storage.objects where name = '30000000-0000-0000-0000-0000000000a1/second.pdf' $$,
  'staff read a resume from their own organization');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select is_empty($$ select 1 from storage.objects where name = '30000000-0000-0000-0000-0000000000a1/second.pdf' $$,
  'another volunteer cannot read it');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is_empty($$ select 1 from storage.objects where name = '30000000-0000-0000-0000-0000000000a1/second.pdf' $$,
  'staff of another organization cannot read it');

reset role;
select * from finish();
rollback;
