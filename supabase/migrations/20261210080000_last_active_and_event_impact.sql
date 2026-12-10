-- Derived values, no new tables: a volunteer's "Last Active" in the CRM (S13)
-- and an event's "Total Impact" on the completed-event modal (S18).
--
-- Last active is the start of the latest event the volunteer attended
-- (attendance marked 'attended'). Sign-in times aren't used: they live in the
-- auth schema and say nothing about volunteering. Staff of the volunteer's
-- organization only.
--
-- It is a function the directory calls once for a page of volunteers, not a
-- computed column on volunteers: a computed column becomes part of the
-- generated volunteers row type, so every select("*") typed as a volunteer
-- would have to name it, and every volunteer read would pay for it.
--
-- Total impact counts the volunteers marked attended and adds up their hours:
-- each signup's own hours if staff set them, otherwise the event's length,
-- the same rule as everywhere else hours are shown. Any member who can see
-- the event can ask, since the numbers say nothing about who attended.

-- One row per volunteer of the caller's organization among the given ids
-- (every one of them when target_volunteer_ids is null); last_active is null
-- for someone who has attended nothing yet. No rows for anyone but staff, or
-- for volunteers of another organization. Definer: the counts read
-- registrations directly.
-- Usage: supabase.rpc("volunteer_last_active", { target_volunteer_ids: ids })
--   -> [{ volunteer_id, last_active }, ...]
create function public.volunteer_last_active(target_volunteer_ids uuid[] default null)
returns table (volunteer_id uuid, last_active timestamptz)
language sql stable security definer set search_path = ''
as $$
  select v.id, max(e.starts_at)
  from public.volunteers v
  left join public.registrations r on r.volunteer_id = v.id and r.attendance_status = 'attended'
  left join public.events e on e.id = r.event_id
  where (select private.is_staff())
    and v.organization_id = (select private.current_org_id())
    and (target_volunteer_ids is null or v.id = any (target_volunteer_ids))
  group by v.id
$$;

revoke execute on function public.volunteer_last_active(uuid[]) from public, anon;
grant execute on function public.volunteer_last_active(uuid[]) to authenticated;

create function private.event_impact(target_event_id uuid)
returns table (attended_count integer, total_hours numeric)
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer,
    coalesce(round(sum(coalesce(r.hours, extract(epoch from e.ends_at - e.starts_at) / 3600)), 2), 0)
  from public.registrations r join public.events e on e.id = r.event_id
  where r.event_id = target_event_id and r.attendance_status = 'attended'
    and ((select auth.uid()) is null or target_event_id in (select private.my_org_event_ids()))
$$;

-- One row for an event the caller can see (the events lookup runs under the
-- events policy), no rows otherwise.
-- Usage: supabase.rpc("event_impact", { target_event_id }).maybeSingle()
--   -> { attended_count, total_hours } | null
create function public.event_impact(target_event_id uuid)
returns table (attended_count integer, total_hours numeric)
language sql stable set search_path = ''
as $$
  select impact.attended_count, impact.total_hours
  from public.events e cross join lateral private.event_impact(e.id) impact
  where e.id = target_event_id
$$;

revoke execute on function public.event_impact(uuid) from public, anon;
grant execute on function public.event_impact(uuid) to authenticated, service_role;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
