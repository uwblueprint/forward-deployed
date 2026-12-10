-- Blasts: staff queue them, the server records how delivery went.
-- Run: npx supabase test db. Rolls back.
-- Users: a0 admin, a5 manager, a1 approved volunteer, b0 admin of org B.
-- Events: e1 in A, f1 in B.

begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- Start from no organization, so the suite also passes on a seeded database.
delete from public.organizations;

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

insert into public.volunteers (id, user_id) values ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1');
insert into public.applications (volunteer_id, status) values ('30000000-0000-0000-0000-0000000000a1', 'approved');

insert into public.events (id, organization_id, status, title, starts_at, ends_at) values
  ('40000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-00000000000a', 'published', 'A published', now() + interval '2 days', now() + interval '2 days 2 hours'),
  ('40000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000b', 'published', 'B published', now() + interval '2 days', now() + interval '2 days 2 hours');

-- Queueing ------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select results_eq($$ insert into public.event_blasts (event_id, subject, body, audience) values
    ('40000000-0000-0000-0000-0000000000e1', 'Parking', 'Use the north lot.', 'registered')
    returning sent_by, delivery_status, sent_at, recipient_count $$,
  $$ values ('20000000-0000-0000-0000-0000000000a5'::uuid, 'queued', null::timestamptz, null::integer) $$,
  'a manager queues a blast; the database records who');
select throws_ok($$ insert into public.event_blasts (event_id, subject, body, delivery_status) values
  ('40000000-0000-0000-0000-0000000000e1', 'x', 'y', 'sent') $$, '42501', null, 'staff cannot mark a blast sent when queueing it');
select throws_ok($$ insert into public.event_blasts (event_id, subject, body, sent_by) values
  ('40000000-0000-0000-0000-0000000000e1', 'x', 'y', '20000000-0000-0000-0000-0000000000a0') $$, '42501', null, 'or name someone else as the sender');
select throws_ok($$ insert into public.event_blasts (event_id, subject, body) values ('40000000-0000-0000-0000-0000000000e1', E' \n', 'y') $$,
  '23514', null, 'a blast needs a subject');
select throws_ok(format($f$ insert into public.event_blasts (event_id, subject, body) values ('40000000-0000-0000-0000-0000000000e1', 'x', %L) $f$, repeat('x', 10001)),
  '23514', null, 'a message over 10000 characters is refused');
select throws_ok($$ insert into public.event_blasts (event_id, subject, body, audience) values ('40000000-0000-0000-0000-0000000000e1', 'x', 'y', 'cancelled') $$,
  '23514', null, 'cancelled signups are not an audience');
select throws_ok($$ insert into public.event_blasts (event_id, subject, body) values ('40000000-0000-0000-0000-0000000000f1', 'x', 'y') $$,
  '42501', null, 'staff cannot queue a blast for another organization''s event');
select throws_ok($$ update public.event_blasts set delivery_status = 'sent', sent_at = now() $$, '42501', null, 'nobody updates a blast directly');
select throws_ok($$ delete from public.event_blasts $$, '42501', null, 'or deletes one');

reset role;
insert into public.event_blasts (id, event_id, subject, body, audience) values
  ('80000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000e1', 'Weather', 'Bring a coat.', 'everyone'),
  ('80000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000e1', 'Thanks', 'Thank you all.', 'attended');
set local role authenticated;

-- The volunteer -----------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is_empty($$ select 1 from public.event_blasts $$, 'volunteers do not read the blast history');
select throws_ok($$ insert into public.event_blasts (event_id, subject, body) values ('40000000-0000-0000-0000-0000000000e1', 'x', 'y') $$,
  '42501', null, 'or send blasts');
select throws_ok($$ select public.record_blast_delivery('80000000-0000-0000-0000-0000000000a2', 'sent', 3) $$,
  '42501', 'Only staff can record a blast''s delivery', 'or record a delivery');

-- Recording delivery ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000b0", "role": "authenticated"}';
select is_empty($$ select 1 from public.event_blasts $$, 'another organization reads none of them');
select throws_ok($$ select public.record_blast_delivery('80000000-0000-0000-0000-0000000000a2', 'sent', 3) $$,
  'P0002', 'Blast not found in your organization', 'or records their delivery');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select throws_ok($$ select public.record_blast_delivery('80000000-0000-0000-0000-0000000000a2', 'queued') $$,
  '22023', null, 'the outcome is sent, not_configured or failed');
select throws_ok($$ select public.record_blast_delivery('80000000-0000-0000-0000-0000000000a2', 'sent') $$,
  '22023', 'A sent blast needs its number of recipients', 'a sent blast says how many it went to');
select results_eq($$ select delivery_status, recipient_count, sent_at = now() from public.record_blast_delivery('80000000-0000-0000-0000-0000000000a2', 'sent', 5) $$,
  $$ values ('sent', 5, true) $$, 'staff record a sent blast');
select throws_ok($$ select public.record_blast_delivery('80000000-0000-0000-0000-0000000000a2', 'failed', null, 'late') $$,
  '55000', null, 'a delivery is recorded once');

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-0000000000a0", "role": "authenticated"}';
select results_eq($$ select delivery_status, sent_at, error from public.record_blast_delivery('80000000-0000-0000-0000-0000000000a3', 'not_configured', null, 'No email provider') $$,
  $$ values ('not_configured', null::timestamptz, 'No email provider') $$, 'with no email provider, the blast says so and has no send time');
select results_eq($$ select delivery_status, char_length(error) from public.record_blast_delivery(
    (select id from public.event_blasts where subject = 'Parking'), 'failed', null, repeat('x', 3000)) $$,
  $$ values ('failed', 2000) $$, 'a failure keeps the first 2000 characters of the error');
select results_eq($$ select subject, delivery_status from public.event_blasts order by created_at, subject $$,
  $$ values ('Parking', 'failed'), ('Thanks', 'not_configured'), ('Weather', 'sent') $$, 'staff read the history');

reset role;
select throws_ok($$ update public.event_blasts set delivery_status = 'sent' where subject = 'Thanks' $$,
  '23514', null, 'a sent blast always has a send time');
select throws_ok($$ insert into public.event_blasts (event_id, subject, body, recipient_count) values ('40000000-0000-0000-0000-0000000000e1', 'x', 'y', -1) $$,
  '23514', null, 'a recipient count is never negative');

select * from finish();
rollback;
