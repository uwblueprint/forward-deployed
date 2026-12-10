-- An event's capacity can't be lowered below the volunteers already
-- registered. The table only checked capacity >= 1, so a direct API update
-- could leave an event reading "12/5" without removing anyone. Only accepted
-- sign-ups (status 'registered') count, as for enforce_event_capacity;
-- pending and cancelled ones don't.
--
-- Checked only when the value goes down (a number below the old one, or a
-- number where there was no limit), so an event that is already over its
-- capacity can still be saved with the same one or a higher one. Applies to
-- everyone, staff and server-side writes included, like the capacity check on
-- sign-ups.
--
-- Errors: 23514, like "This event is full".

-- The UPDATE has already locked the event row when this runs, and
-- enforce_event_capacity locks the same row, so a sign-up and a lower
-- capacity are decided one after the other. At read committed (the API's
-- level) the count then sees a sign-up that committed while this waited.
-- Definer because staff can't always see every registration.
create function private.guard_event_capacity() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  registered integer;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Change capacity at read committed isolation so registrations can be counted';
  end if;
  select count(*) into registered from public.registrations where event_id = new.id and status = 'registered';
  if registered > new.capacity then
    raise exception 'Capacity can''t be lower than the % volunteers already registered', registered
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger guard_event_capacity
  before update of capacity on public.events
  for each row when (new.capacity is not null and (old.capacity is null or new.capacity < old.capacity))
  execute function private.guard_event_capacity();

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
