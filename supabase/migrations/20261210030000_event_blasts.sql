-- Blasts (S7): an email staff send to the people on an event's roster, from
-- the Manage Event "Blasts" tab ("Send Blast": subject, message; then a
-- history with each blast's details).
--
-- The database never sends email. It keeps the blast and its delivery result:
--   1. staff insert the blast (it starts as 'queued');
--   2. the app server sends it, or finds no email provider configured;
--   3. the server records the outcome with
--      supabase.rpc("record_blast_delivery", { target_blast_id, outcome, recipients?, error_message? }).
-- A blast is recorded once; there is no other way to change it through the API.
--
-- Audience (who the server sends to, by registration status):
--   registered  holds a spot (status 'registered');
--   pending     waiting for staff review (status 'pending');
--   attended    marked attended (one design shows "Attended volunteers");
--   everyone    everyone on the roster: registered or pending. Cancelled and
--               rejected signups never get blasts.
--
-- Errors: 42501 not staff of the blast's organization, P0002 no such blast in
-- the caller's organization, 55000 already recorded, 22023 a bad outcome.

create table public.event_blasts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  subject text not null,
  body text not null,
  audience text not null default 'registered',
  sent_by uuid references public.users (id) on delete set null, -- set by the database
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  recipient_count integer,
  delivery_status text not null default 'queued',
  error text,
  constraint event_blasts_subject_text check (subject ~ '\S' and char_length(subject) <= 200),
  constraint event_blasts_body_text check (body ~ '\S' and char_length(body) <= 10000),
  constraint event_blasts_audience_check check (audience in ('registered', 'pending', 'attended', 'everyone')),
  constraint event_blasts_delivery_status_check check (delivery_status in ('queued', 'sent', 'not_configured', 'failed')),
  constraint event_blasts_recipient_count_range check (recipient_count >= 0),
  constraint event_blasts_error_length check (char_length(error) <= 2000),
  -- Sent means a send time; nothing else has one.
  constraint event_blasts_sent_at_when_sent check ((delivery_status = 'sent') = (sent_at is not null))
);

create index on public.event_blasts (event_id, created_at desc);
create index on public.event_blasts (sent_by);

alter table public.event_blasts enable row level security;

revoke all on table public.event_blasts from anon, authenticated;
grant select, insert, update, delete on table public.event_blasts to service_role;
grant select on table public.event_blasts to authenticated;
grant insert (event_id, subject, body, audience) on table public.event_blasts to authenticated;

-- The sender is whoever inserted it, as on application notes.
create function private.stamp_event_blast() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not (select private.is_trusted_role()) then
    new.sent_by = (select auth.uid());
  end if;
  return new;
end;
$$;

create trigger stamp_event_blast
  before insert on public.event_blasts
  for each row execute function private.stamp_event_blast();

create policy "event_blasts: staff read own org"
  on public.event_blasts for select to authenticated
  using ((select private.is_staff()) and event_id in (select private.my_org_event_ids()));

create policy "event_blasts: staff create in own org"
  on public.event_blasts for insert to authenticated
  with check ((select private.is_staff()) and event_id in (select private.my_org_event_ids()));

-- Records what happened when the server sent a queued blast: 'sent' (with how
-- many people it went to), 'not_configured' (no email provider), or 'failed'
-- (with the provider's error, cut to 2000 characters). Staff of the blast's organization only, once
-- per blast. Definer because nobody has an update grant on the table.
-- Usage: supabase.rpc("record_blast_delivery", { target_blast_id, outcome, recipients?, error_message? })
create function public.record_blast_delivery(
  target_blast_id uuid,
  outcome text,
  recipients integer default null,
  error_message text default null
) returns public.event_blasts
language plpgsql security definer set search_path = ''
as $$
declare
  blast public.event_blasts;
begin
  if not coalesce((select private.is_staff()), false) then
    raise exception 'Only staff can record a blast''s delivery' using errcode = '42501';
  end if;
  if (outcome in ('sent', 'not_configured', 'failed')) is not true then
    raise exception 'The outcome must be sent, not_configured or failed' using errcode = '22023';
  end if;
  if outcome = 'sent' and recipients is null then
    raise exception 'A sent blast needs its number of recipients' using errcode = '22023';
  end if;

  select * into blast from public.event_blasts
  where id = target_blast_id and event_id in (select private.my_org_event_ids())
  for update;
  if not found then
    raise exception 'Blast not found in your organization' using errcode = 'P0002';
  end if;
  if blast.delivery_status <> 'queued' then
    raise exception 'This blast''s delivery is already recorded' using errcode = '55000';
  end if;

  update public.event_blasts
  set delivery_status = outcome,
      sent_at = case when outcome = 'sent' then now() end,
      recipient_count = recipients,
      error = case when outcome = 'sent' then null else left(error_message, 2000) end
  where id = blast.id
  returning * into blast;
  return blast;
end;
$$;

revoke execute on function public.record_blast_delivery(uuid, text, integer, text) from public, anon;
grant execute on function public.record_blast_delivery(uuid, text, integer, text) to authenticated;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
