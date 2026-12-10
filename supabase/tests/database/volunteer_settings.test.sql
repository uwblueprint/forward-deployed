-- Volunteer settings: avatar, bio, notification preferences, and deleting your own account.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a5 manager, a1 and a2 approved volunteers, b1 volunteer of org B.
-- a2 has a full history (application, note, registration with attendance, files) and deletes their account.

begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id in ('avatars', 'resumes', 'signed-waivers', 'registration-files');

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-0000000000a0', 'admin.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a5', 'manager.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a1', 'one.a@example.com'),
  ('20000000-0000-0000-0000-0000000000a2', 'two.a@example.com'),
  ('20000000-0000-0000-0000-0000000000b1', 'one.b@example.com');

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Org A'),
  ('10000000-0000-0000-0000-00000000000b', 'Org B');

insert into public.memberships (user_id, organization_id, role) values
  ('20000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-00000000000a', 'admin'),
  ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'manager'),
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'volunteer'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'volunteer');

insert into public.volunteers (id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2'),
  ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1');
insert into public.applications (id, volunteer_id, resume_path) values
  ('60000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1', null),
  ('60000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a2/resume.pdf');
update public.applications set status = 'approved' where id::text like '60000000-0000-0000-0000-0000000000a_';
insert into public.application_notes (application_id, internal_note) values ('60000000-0000-0000-0000-0000000000a2', 'Reliable.');
insert into public.application_drafts (volunteer_id, responses) values ('30000000-0000-0000-0000-0000000000a2', '{}');
insert into public.volunteer_availability (volunteer_id, weekday, shift) values ('30000000-0000-0000-0000-0000000000a2', 'monday', 'morning');

insert into public.events (id, organization_id, status, title, starts_at, ends_at) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'published', 'Started', now() - interval '1 hour', now() + interval '1 hour');
insert into public.registrations (event_id, volunteer_id, attendance_status) values
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a1', 'attended'),
  ('40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a2', 'attended');
insert into public.signed_waivers (volunteer_id, storage_path) values ('30000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a2/waiver.pdf');

insert into storage.objects (bucket_id, name) values
  ('resumes', '30000000-0000-0000-0000-0000000000a2/resume.pdf'),
  ('signed-waivers', '30000000-0000-0000-0000-0000000000a2/waiver.pdf'),
  ('registration-files', '30000000-0000-0000-0000-0000000000a2/form.pdf'),
  ('avatars', '30000000-0000-0000-0000-0000000000a2/me.png'),
  ('avatars', '30000000-0000-0000-0000-0000000000a1/kept.png');

select results_eq($$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars' $$,
  $$ values (true, 2097152::bigint, array['image/jpeg', 'image/png', 'image/webp']) $$, 'avatars are public images up to 2 MB');

-- Profile settings -------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('avatars', '30000000-0000-0000-0000-0000000000a1/me.png') $$,
  'a volunteer uploads an avatar into their own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('avatars', '30000000-0000-0000-0000-0000000000a2/me2.png') $$,
  '42501', null, 'not into someone else''s');
select lives_ok($$ update public.volunteers set avatar_path = '30000000-0000-0000-0000-0000000000a1/me.png', bio = 'Weekend driver.',
  notification_preferences = '{"email": true, "text": false}' where id = '30000000-0000-0000-0000-0000000000a1' $$,
  'a volunteer sets their avatar, bio and notification preferences');
select throws_ok($$ update public.volunteers set avatar_path = '30000000-0000-0000-0000-0000000000a2/me.png' where id = '30000000-0000-0000-0000-0000000000a1' $$,
  '23514', null, 'an avatar sits in the volunteer''s own folder');
select throws_ok($$ update public.volunteers set bio = repeat('x', 161) where id = '30000000-0000-0000-0000-0000000000a1' $$,
  '23514', null, 'a bio is one line, at most 160 characters');
select throws_ok($$ update public.volunteers set notification_preferences = '[true]' where id = '30000000-0000-0000-0000-0000000000a1' $$,
  '23514', null, 'notification preferences are an object');
select throws_ok(format($f$ update public.volunteers set notification_preferences = jsonb_build_object('x', %L) where id = '30000000-0000-0000-0000-0000000000a1' $f$, repeat('x', 2000)),
  '23514', null, 'and small');
select isnt_empty($$ delete from storage.objects where bucket_id = 'avatars' and name = '30000000-0000-0000-0000-0000000000a1/kept.png' returning 1 $$,
  'a volunteer removes an old avatar');
select is_empty($$ update storage.objects set name = '30000000-0000-0000-0000-0000000000a1/x.png' where bucket_id = 'avatars' returning 1 $$,
  'or overwrites one in place');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select lives_ok($$ update public.volunteers set bio = 'Drives on weekends.' where id = '30000000-0000-0000-0000-0000000000a1' $$, 'staff edit a bio like the rest of the profile');
select throws_ok($$ update public.volunteers set notification_preferences = '{"email": false}' where id = '30000000-0000-0000-0000-0000000000a1' $$,
  '42501', 'Only the volunteer can change their notification preferences', 'but not someone''s notification preferences');
select lives_ok($$ update public.volunteers set notification_preferences = '{"text": false, "email": true}', phone = '519-555-0100' where id = '30000000-0000-0000-0000-0000000000a1' $$,
  'saving a whole profile back with the same preferences is fine');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('avatars', '30000000-0000-0000-0000-0000000000a1/staff.png') $$,
  '42501', null, 'staff cannot upload someone''s avatar');

-- Deleting an account ---------------------------------------------------------------------------

select throws_ok($$ select public.delete_my_account() $$, '42501', 'Admins and managers cannot delete their own account', 'a manager cannot delete their account');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select throws_ok($$ select public.delete_my_account() $$, '42501', 'Admins and managers cannot delete their own account', 'nor can an admin');
select is((select count(*) from public.users where id = '20000000-0000-0000-0000-0000000000a0'), 1::bigint, 'the admin is still there');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select results_eq($$ select bucket_id, name from public.delete_my_account() $$,
  $$ values ('avatars', '30000000-0000-0000-0000-0000000000a2/me.png'), ('registration-files', '30000000-0000-0000-0000-0000000000a2/form.pdf'),
            ('resumes', '30000000-0000-0000-0000-0000000000a2/resume.pdf'), ('signed-waivers', '30000000-0000-0000-0000-0000000000a2/waiver.pdf') $$,
  'a volunteer deletes their account and gets back their files to remove');
reset role;

select is((select count(*) from auth.users where id = '20000000-0000-0000-0000-0000000000a2'), 0::bigint, 'the login is gone');
select is((select count(*) from public.users where id = '20000000-0000-0000-0000-0000000000a2'), 0::bigint, 'the user row is gone');
select is((select count(*) from public.memberships where user_id = '20000000-0000-0000-0000-0000000000a2'), 0::bigint, 'the membership is gone');
select is((select count(*) from public.volunteers where user_id = '20000000-0000-0000-0000-0000000000a2'), 0::bigint, 'the profile is gone');
select is((select count(*) from public.applications where volunteer_id = '30000000-0000-0000-0000-0000000000a2')
  + (select count(*) from public.application_notes where application_id = '60000000-0000-0000-0000-0000000000a2'), 0::bigint,
  'with the application and its note');
select is((select count(*) from public.registrations where volunteer_id = '30000000-0000-0000-0000-0000000000a2'), 0::bigint, 'and the registration');
select is((select count(*) from public.application_drafts where volunteer_id = '30000000-0000-0000-0000-0000000000a2')
  + (select count(*) from public.volunteer_availability where volunteer_id = '30000000-0000-0000-0000-0000000000a2')
  + (select count(*) from public.signed_waivers where volunteer_id = '30000000-0000-0000-0000-0000000000a2'), 0::bigint,
  'and the draft, availability and signed waiver records');
select results_eq($$ select action, old_value, new_value from public.audit_log
    where entity_id in ('20000000-0000-0000-0000-0000000000a2', '60000000-0000-0000-0000-0000000000a2') order by id $$,
  $$ values ('role', null, 'volunteer'), ('application_status', 'pending', 'approved'), ('role', 'volunteer', null) $$,
  'the audit log keeps their history and records them leaving');
select is((select actor_id from public.audit_log where entity_id = '20000000-0000-0000-0000-0000000000a2' and new_value is null),
  '20000000-0000-0000-0000-0000000000a2'::uuid, 'by their own hand');
select results_eq($$ select count(*) from public.registrations where event_id = '40000000-0000-0000-0000-0000000000e1' $$,
  $$ values (1::bigint) $$, 'other volunteers'' registrations stay');
select is((select count(*) from public.volunteers where user_id in ('20000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000b1')), 2::bigint,
  'and so do other volunteers');
select is((select count(*) from storage.objects where bucket_id = 'resumes' and name like '30000000-0000-0000-0000-0000000000a2/%'), 1::bigint,
  'stored files wait for the server to remove them');

select * from finish();
rollback;
