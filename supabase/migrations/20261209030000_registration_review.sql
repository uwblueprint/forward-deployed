-- Signups that wait for staff (the designs' "Pending Review" tab, whose rows
-- read "On waitlist"). One queue, two ways in:
--   - the event requires approval: every volunteer signup waits;
--   - the event is full and has a waitlist: the signup waits instead of failing.
-- Staff accept (pending -> registered, which must fit the capacity: only
-- accepted volunteers count towards it) or reject (pending -> rejected).
-- Nobody is promoted automatically.
--
-- Errors: 42501 when a volunteer tries to accept, reject or reopen a signup.

alter table public.events
  add column requires_approval boolean not null default false,
  add column waitlist_enabled boolean not null default false;

grant insert (requires_approval, waitlist_enabled), update (requires_approval, waitlist_enabled)
  on table public.events to authenticated;

alter table public.registrations
  add column reviewed_by uuid references public.users (id) on delete set null,
  add column reviewed_at timestamptz;

-- Attendance belongs to someone who holds a spot.
alter table public.registrations drop constraint registrations_no_attendance_when_cancelled;
alter table public.registrations
  add constraint registrations_attendance_only_when_registered
  check (status = 'registered' or attendance_status is null);

-- Spots still free, or null when the event has no limit. Locks the event row
-- first, like enforce_event_capacity, so two people asking at once are
-- answered one after the other. Definer: callers can't count other people's
-- registrations.
create function private.event_spots_left(target_event_id uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  spots integer;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Register at read committed isolation so capacity can be checked';
  end if;
  select capacity into spots from public.events where id = target_event_id for no key update;
  if spots is null then
    return null;
  end if;
  return spots - (select count(*) from public.registrations where event_id = target_event_id and status = 'registered');
end;
$$;

-- Decides where a signup lands and stamps reviews. Runs as the caller, like
-- the other guards (is_trusted_role reads current_user).
create function private.route_registration() returns trigger
language plpgsql set search_path = ''
as $$
declare
  needs_approval boolean;
  has_waitlist boolean;
begin
  if (select private.is_trusted_role()) then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.status = old.status then
    return new;
  end if;

  if coalesce((select private.is_staff()), false) then
    if tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('registered', 'rejected') then
      new.reviewed_by = (select auth.uid());
      new.reviewed_at = now();
    end if;
    return new;
  end if;

  -- A volunteer, on their own signup.
  if tg_op = 'UPDATE' and old.status = 'rejected' then
    raise exception 'A rejected registration cannot be changed' using errcode = '42501';
  end if;
  if new.status = 'rejected' then
    raise exception 'Only staff can reject a registration' using errcode = '42501';
  end if;
  if new.status = 'cancelled' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'pending' then
    raise exception 'Only staff can accept a registration' using errcode = '42501';
  end if;

  -- Asking for a spot ('registered', or 'pending' sent by a client that
  -- already knows): the event decides whether they wait.
  select requires_approval, waitlist_enabled into needs_approval, has_waitlist
  from public.events where id = new.event_id;
  if needs_approval or (has_waitlist and coalesce(private.event_spots_left(new.event_id), 1) <= 0) then
    new.status = 'pending';
  else
    new.status = 'registered';
  end if;
  return new;
end;
$$;

create trigger route_registration
  before insert or update of status on public.registrations
  for each row execute function private.route_registration();

-- A volunteer's insert may now land as pending (the trigger above decides).
drop policy "registrations: approved volunteers or staff create" on public.registrations;
create policy "registrations: approved volunteers or staff create"
  on public.registrations for insert to authenticated
  with check (
    (
      volunteer_id = (select private.current_volunteer_id())
      and (select private.is_approved_volunteer())
      and status in ('registered', 'pending')
      and private.is_open_event(event_id)
    )
    or (
      (select private.is_staff())
      and event_id in (select private.my_org_event_ids())
      and volunteer_id in (select private.my_org_volunteer_ids())
    )
  );

-- Signups waiting for staff, for the caller's organization only.
create function private.pending_count(target_event_id uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.registrations
  where event_id = target_event_id and status = 'pending'
    and ((select auth.uid()) is null or target_event_id in (select private.my_org_event_ids()))
$$;

-- Selectable like a column: from("events").select("*, pending_count").
create function public.pending_count(public.events) returns integer
language sql stable set search_path = ''
as $$ select private.pending_count(e.id) from public.events e where e.id = $1.id $$;

revoke execute on function public.pending_count(public.events) from public, anon;
grant execute on function public.pending_count(public.events) to authenticated, service_role;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
