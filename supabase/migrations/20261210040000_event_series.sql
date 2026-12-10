-- Recurring events (S8): the create form's "Repeats" menu (Does not repeat,
-- Daily, Weekly, Bi-weekly, Monthly; "Custom" isn't designed yet) and the
-- volunteer's "Every Monday until Jan 24" card.
--
-- A series only describes the pattern. Each date is an ordinary event row
-- with series_id set, so capacity, sign-ups, attendance, hours and status stay
-- per date, and editing or cancelling one date touches only that row. The app
-- server creates every occurrence up front: insert the series, then insert all
-- its events in one request (one statement, so all or none); if that fails,
-- delete the series.
--
-- Rules chosen where the designs are silent:
--   - the pattern repeats from the first event's own date and time: weekly and
--     bi-weekly on its weekday, monthly on its day of the month; so the series
--     stores no weekdays or interval;
--   - it ends on a date (until_date) or after a number of events
--     (occurrence_count), exactly one of the two;
--   - at most 52 events per series, however it ends, checked as events join it;
--   - deleting a series keeps its events, as one-off events.
--
-- Errors: 42501 not staff, 23514 over 52 events or a bad pattern.

create table public.event_series (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  frequency text not null,
  until_date date,
  occurrence_count integer,
  created_by uuid references public.users (id) on delete set null, -- set by the database
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_series_frequency_check check (frequency in ('daily', 'weekly', 'biweekly', 'monthly')),
  constraint event_series_occurrence_count_range check (occurrence_count between 1 and 52),
  constraint event_series_one_end check ((until_date is null) <> (occurrence_count is null)),
  constraint event_series_id_organization_id_key unique (id, organization_id)
);

create index on public.event_series (organization_id);
create index on public.event_series (created_by);

create trigger set_updated_at before update on public.event_series
  for each row execute function private.set_updated_at();
alter table public.event_series enable row level security;

revoke all on table public.event_series from anon, authenticated;
grant select, insert, update, delete on table public.event_series to service_role;
grant select, delete on table public.event_series to authenticated;
grant insert (organization_id, frequency, until_date, occurrence_count) on table public.event_series to authenticated;
grant update (frequency, until_date, occurrence_count) on table public.event_series to authenticated;

create function private.stamp_event_series() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not (select private.is_trusted_role()) then
    new.created_by = (select auth.uid());
  end if;
  return new;
end;
$$;

create trigger stamp_event_series
  before insert on public.event_series
  for each row execute function private.stamp_event_series();

create policy "event_series: staff create in own org"
  on public.event_series for insert to authenticated
  with check ((select private.is_staff()) and organization_id = (select private.current_org_id()));

create policy "event_series: staff update in own org"
  on public.event_series for update to authenticated
  using ((select private.is_staff()) and organization_id = (select private.current_org_id()))
  with check ((select private.is_staff()) and organization_id = (select private.current_org_id()));

create policy "event_series: staff delete in own org"
  on public.event_series for delete to authenticated
  using ((select private.is_staff()) and organization_id = (select private.current_org_id()));

-------------------------------------------------------------------------------
-- Events in a series
-------------------------------------------------------------------------------

-- The foreign key holds the organization too, so an event can only join a
-- series of its own organization. Deleting the series clears series_id only.
alter table public.events
  add column series_id uuid,
  add constraint events_series_fkey foreign key (series_id, organization_id)
    references public.event_series (id, organization_id) on delete set null (series_id);

create index events_series_id_idx on public.events (series_id) where series_id is not null;

-- Staff can also take one date out of its series by clearing series_id.
grant insert (series_id), update (series_id) on table public.events to authenticated;

-- Staff see their organization's series; volunteers see the series of events
-- they can see (the events subquery runs under the events policy), for the
-- "Every Monday until ..." line.
create policy "event_series: staff read own org, members with a visible event"
  on public.event_series for select to authenticated
  using (
    organization_id = (select private.current_org_id())
    and ((select private.is_staff()) or exists (select 1 from public.events e where e.series_id = event_series.id))
  );

-- Runs after the row is written, with the series row locked, so two requests
-- adding dates at once are counted one after the other. Definer so the count
-- includes every event, whatever the caller can see. The lock only works at
-- read committed (the API's level), as for capacity.
create function private.enforce_series_size() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Add events to a series at read committed isolation so its size can be checked';
  end if;
  perform 1 from public.event_series where id = new.series_id for no key update;
  if (select count(*) from public.events where series_id = new.series_id) > 52 then
    raise exception 'A series can have at most 52 events' using errcode = '23514';
  end if;
  return null;
end;
$$;

create trigger enforce_series_size
  after insert on public.events
  for each row when (new.series_id is not null)
  execute function private.enforce_series_size();

create trigger enforce_series_size_on_update
  after update of series_id on public.events
  for each row when (new.series_id is not null and new.series_id is distinct from old.series_id)
  execute function private.enforce_series_size();

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
