-- Waivers: the blank one staff provide, and the signed copies volunteers upload.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a5 manager, a1 approved volunteer, a2 pending volunteer, b0 admin of org B.
-- Events: e1 published in A, e2 draft in A, f1 published in B.

begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;
-- Deleting stored files with SQL is refused unless a transaction asks for it.
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id in ('waivers', 'signed-waivers');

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
  ('30000000-0000-0000-0000-0000000000a2', 'pending');

insert into public.events (id, organization_id, status, title, starts_at, ends_at) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'published', 'A published', now() + interval '2 days', now() + interval '2 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-00000000000a', 'draft', 'A draft', now() + interval '3 days', now() + interval '3 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000b', 'published', 'B published', now() + interval '2 days', now() + interval '2 days 2 hours');

select results_eq($$ select id, public, file_size_limit, allowed_mime_types from storage.buckets where id in ('waivers', 'signed-waivers') order by id $$,
  $$ values ('signed-waivers', false, 5242880::bigint, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
            ('waivers', false, 5242880::bigint, array['application/pdf']) $$,
  'blank waivers are private PDFs; signed copies are private PDFs or photos, 5 MB each');

-- The blank waiver ----------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('waivers', '10000000-0000-0000-0000-00000000000a/waiver.pdf') $$,
  'a manager uploads a blank waiver into the organization''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('waivers', '10000000-0000-0000-0000-00000000000b/waiver.pdf') $$,
  '42501', null, 'but not into another organization''s');
insert into storage.objects (bucket_id, name) values ('waivers', '10000000-0000-0000-0000-00000000000a/old.pdf');
select isnt_empty($$ delete from storage.objects where bucket_id = 'waivers' and name = '10000000-0000-0000-0000-00000000000a/old.pdf' returning 1 $$,
  'and removes an old one');
select lives_ok($$ update public.events set waiver_path = '10000000-0000-0000-0000-00000000000a/waiver.pdf' where id = '40000000-0000-0000-0000-0000000000e1' $$,
  'a manager gives an event its own waiver');
select throws_ok($$ update public.events set waiver_path = '10000000-0000-0000-0000-00000000000b/waiver.pdf' where id = '40000000-0000-0000-0000-0000000000e1' $$,
  '23514', null, 'an event''s waiver sits in its organization''s folder');
select is_empty($$ update public.organizations set waiver_path = '10000000-0000-0000-0000-00000000000a/waiver.pdf' returning id $$,
  'a manager cannot set the organization''s waiver');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select lives_ok($$ update public.organizations set waiver_path = '10000000-0000-0000-0000-00000000000a/waiver.pdf' where id = '10000000-0000-0000-0000-00000000000a' $$,
  'an admin sets the organization''s waiver');
select throws_ok($$ update public.organizations set waiver_path = 'elsewhere/waiver.pdf' where id = '10000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'the organization''s waiver sits in its own folder');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select isnt_empty($$ select 1 from storage.objects where bucket_id = 'waivers' and name = '10000000-0000-0000-0000-00000000000a/waiver.pdf' $$,
  'a pending volunteer downloads the blank waiver');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('waivers', '10000000-0000-0000-0000-00000000000a/mine.pdf') $$,
  '42501', null, 'a volunteer cannot upload a blank waiver');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is_empty($$ select 1 from storage.objects where bucket_id = 'waivers' $$, 'another organization cannot download it');

-- Signing --------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('signed-waivers', '30000000-0000-0000-0000-0000000000a1/signed.pdf') $$,
  'a volunteer uploads their signed copy into their own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('signed-waivers', '30000000-0000-0000-0000-0000000000a2/signed.pdf') $$,
  '42501', null, 'not into someone else''s');
select lives_ok($$ insert into public.signed_waivers (volunteer_id, storage_path, file_name, file_size) values
  ('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1/signed.pdf', 'agreement.pdf', 2400000) $$,
  'a volunteer records their signed copy of the organization''s waiver');
select throws_ok($$ insert into public.signed_waivers (volunteer_id, storage_path) values
  ('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a2/signed.pdf') $$,
  '23514', null, 'a signed copy is a file in the volunteer''s own folder');
select throws_ok($$ insert into public.signed_waivers (volunteer_id, storage_path) values
  ('30000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a2/signed.pdf') $$,
  '42501', null, 'a volunteer cannot record a copy for someone else');
select throws_ok($$ insert into public.signed_waivers (volunteer_id, event_id, storage_path) values
  ('30000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000e2', '30000000-0000-0000-0000-0000000000a1/draft.pdf') $$,
  '42501', null, 'or for an event they cannot see');
select throws_ok($$ insert into public.signed_waivers (volunteer_id, event_id, storage_path) values
  ('30000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000f1', '30000000-0000-0000-0000-0000000000a1/b.pdf') $$,
  '42501', null, 'or for another organization''s event');
select lives_ok($$ insert into public.signed_waivers (volunteer_id, event_id, storage_path) values
  ('30000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000e1', '30000000-0000-0000-0000-0000000000a1/event.pdf') $$,
  'a volunteer records their copy of an event''s waiver');
select lives_ok($$ insert into public.signed_waivers (volunteer_id, storage_path) values
  ('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1/signed-again.pdf') $$,
  'signing again adds a copy');

select throws_ok($$ update public.signed_waivers set storage_path = '30000000-0000-0000-0000-0000000000a1/other.pdf' $$,
  '42501', null, 'a signed copy cannot be changed');
select throws_ok($$ delete from public.signed_waivers $$, '42501', null, 'or deleted');
select is_empty($$ delete from storage.objects where bucket_id = 'signed-waivers' and name = '30000000-0000-0000-0000-0000000000a1/signed.pdf' returning 1 $$,
  'a recorded file cannot be removed');
select is_empty($$ update storage.objects set name = '30000000-0000-0000-0000-0000000000a1/moved.pdf' where bucket_id = 'signed-waivers' returning 1 $$,
  'or overwritten or moved');
reset role;
delete from storage.objects where bucket_id = 'signed-waivers' and name = '30000000-0000-0000-0000-0000000000a1/signed.pdf';
set local role authenticated;
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('signed-waivers', '30000000-0000-0000-0000-0000000000a1/signed.pdf') $$,
  '42501', null, 'nothing can be uploaded at a path a signed copy already names');
reset role;
insert into storage.objects (bucket_id, name) values ('signed-waivers', '30000000-0000-0000-0000-0000000000a1/signed.pdf');
set local role authenticated;

-- Who reads the copies ------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select is_empty($$ select 1 from public.signed_waivers $$, 'another volunteer reads no one else''s copies');
select is_empty($$ select 1 from storage.objects where bucket_id = 'signed-waivers' $$, 'or their files');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select results_eq($$ select count(*) from public.signed_waivers where volunteer_id = '30000000-0000-0000-0000-0000000000a1' $$,
  $$ values (3::bigint) $$, 'staff read the organization''s signed copies');
select isnt_empty($$ select 1 from storage.objects where bucket_id = 'signed-waivers' and name = '30000000-0000-0000-0000-0000000000a1/signed.pdf' $$,
  'and open the files');
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is_empty($$ select 1 from public.signed_waivers $$, 'another organization reads none');

reset role;
select * from finish();
rollback;
