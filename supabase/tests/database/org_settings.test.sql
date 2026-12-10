-- Organization-set onboarding values, the org-assets bucket, and auto-accept.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a5 manager, a1 and a2 volunteers who haven't applied, a3 a volunteer
-- staff rejected, b0 admin and b1 volunteer of org B.

begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'org-assets';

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
insert into public.applications (volunteer_id, status) values ('30000000-0000-0000-0000-0000000000a3', 'rejected');

select results_eq($$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'org-assets' $$,
  $$ values (true, 5242880::bigint, array['image/jpeg', 'image/png', 'image/webp']) $$, 'organization images are public, up to 5 MB');

-- Organization-set values ------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('org-assets', '10000000-0000-0000-0000-00000000000a/team.jpg') $$,
  'an admin uploads the onboarding photo into the organization''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('org-assets', '10000000-0000-0000-0000-00000000000b/team.jpg') $$,
  '42501', null, 'not into another organization''s');
insert into storage.objects (bucket_id, name) values ('org-assets', '10000000-0000-0000-0000-00000000000a/old.jpg');
select isnt_empty($$ delete from storage.objects where bucket_id = 'org-assets' and name = '10000000-0000-0000-0000-00000000000a/old.jpg' returning 1 $$,
  'an admin removes an old image');
select lives_ok($$ update public.organizations set contact_email = 'hello@example.org', estimated_review_time = '3-10 days',
  onboarding_tagline = 'We build tech for nonprofits.', onboarding_image_path = '10000000-0000-0000-0000-00000000000a/team.jpg'
  where id = '10000000-0000-0000-0000-00000000000a' $$, 'an admin sets the onboarding values');
select throws_ok($$ update public.organizations set contact_email = 'not an address' where id = '10000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'the contact address must look like one');
select throws_ok($$ update public.organizations set estimated_review_time = repeat('x', 51) where id = '10000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'the review time is short text');
select throws_ok($$ update public.organizations set onboarding_tagline = repeat('x', 301) where id = '10000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'the tagline is at most 300 characters');
select throws_ok($$ update public.organizations set onboarding_image_path = '10000000-0000-0000-0000-00000000000b/team.jpg' where id = '10000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'the photo sits in the organization''s own folder');
select is_empty($$ update public.organizations set auto_accept_applications = true where id = '10000000-0000-0000-0000-00000000000b' returning id $$,
  'an admin cannot change another organization');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select is_empty($$ update public.organizations set estimated_review_time = '1 day' returning id $$, 'a manager cannot change them');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('org-assets', '10000000-0000-0000-0000-00000000000a/other.jpg') $$,
  '42501', null, 'or upload organization images');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select results_eq($$ select contact_email, estimated_review_time, onboarding_tagline, auto_accept_applications from public.organizations $$,
  $$ values ('hello@example.org', '3-10 days', 'We build tech for nonprofits.', false) $$, 'a volunteer reads them while onboarding');
select is_empty($$ update public.organizations set auto_accept_applications = true returning id $$, 'a volunteer cannot turn on auto-accept');

-- Auto-accept off ----------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select lives_ok($$ insert into public.applications (volunteer_id) values ('30000000-0000-0000-0000-0000000000a2') $$, 'a volunteer applies');
select is((select status::text from public.applications where volunteer_id = '30000000-0000-0000-0000-0000000000a2'), 'pending',
  'with auto-accept off the application waits for review');

-- Auto-accept on -------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select lives_ok($$ update public.organizations set auto_accept_applications = true where id = '10000000-0000-0000-0000-00000000000a' $$,
  'an admin turns on auto-accept');
select is((select status::text from public.applications where volunteer_id = '30000000-0000-0000-0000-0000000000a2'), 'pending',
  'applications already waiting stay with staff');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ insert into public.applications (volunteer_id) values ('30000000-0000-0000-0000-0000000000a1') $$, 'a volunteer applies');
select results_eq($$ select a.status::text, a.reviewed_by, a.reviewed_at is not null, v.status::text from public.applications a join public.volunteers v on v.id = a.volunteer_id
    where a.volunteer_id = '30000000-0000-0000-0000-0000000000a1' $$,
  $$ values ('approved', null::uuid, true, 'approved') $$, 'their first application is approved at once, by nobody, and they are approved');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';
select lives_ok($$ insert into public.applications (volunteer_id) values ('30000000-0000-0000-0000-0000000000a3') $$, 'a rejected volunteer reapplies');
select results_eq($$ select status::text from public.applications where volunteer_id = '30000000-0000-0000-0000-0000000000a3' order by submitted_at desc limit 1 $$,
  $$ values ('pending') $$, 'someone staff turned down waits for review again');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';
select lives_ok($$ insert into public.applications (volunteer_id) values ('30000000-0000-0000-0000-0000000000b1') $$, 'a volunteer of another organization applies');
select results_eq($$ select status::text from public.applications $$, $$ values ('pending') $$, 'another organization''s setting does not apply');

-- The audit log ------------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select lives_ok($$ select public.decide_application((select id from public.applications where volunteer_id = '30000000-0000-0000-0000-0000000000a2'), 'approved') $$,
  'staff still decide the applications that wait');
select results_eq($$ select actor_id, old_value, new_value, reason from public.audit_log where action = 'application_status'
    and entity_id = (select id from public.applications where volunteer_id = '30000000-0000-0000-0000-0000000000a1') $$,
  $$ values (null::uuid, 'pending', 'approved', 'auto_accept') $$, 'the audit log says the approval was automatic');
select results_eq($$ select actor_id, reason from public.audit_log where action = 'application_status'
    and entity_id = (select id from public.applications where volunteer_id = '30000000-0000-0000-0000-0000000000a2') $$,
  $$ values ('20000000-0000-0000-0000-0000000000a0'::uuid, null::text) $$, 'a staff decision in the same transaction is logged as theirs');

reset role;
select throws_ok($$ insert into public.audit_log (organization_id, action, entity_id, reason) values ('10000000-0000-0000-0000-00000000000a', 'application_status', gen_random_uuid(), 'because') $$,
  '23514', null, 'reason is a known value');
select throws_ok($$ update public.audit_log set reason = null where reason = 'auto_accept' $$,
  '42501', 'The audit log is append-only', 'and the automatic entry cannot be edited');

select * from finish();
rollback;
