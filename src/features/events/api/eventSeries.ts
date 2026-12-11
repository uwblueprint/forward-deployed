import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import type { Event } from "@/lib/adapters/types"
import { RLS_VIOLATION } from "@/lib/pg-errors"
import { backendError } from "@/lib/server-errors"
import type { Database, TablesInsert } from "@/lib/supabase/database.types"
import { requireStaffMembership } from "@/lib/staff-session"

import type { EventRepeat } from "../schemas/eventSchema"
import { seriesOccurrences } from "../utils/eventSeries"
import type { EventMutationResult } from "./manageEvents"

const CONTEXT = "events/eventSeries"
const EVENT_COLUMNS = "*, registration_count, pending_count"

/**
 * Creates a series and all its events: the series row first, then every
 * date in one insert (one statement, so all or none), and the series is
 * deleted again if that insert fails. Each event is an ordinary event row
 * with series_id set, so sign-ups, capacity and status stay per date.
 * Throws on a database error.
 */
export async function createSeriesEvents(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  first: Omit<TablesInsert<"events">, "organization_id" | "series_id">,
  repeat: EventRepeat
): Promise<Event[]> {
  const { data: series, error: seriesError } = await supabase
    .from("event_series")
    .insert({
      organization_id: organizationId,
      frequency: repeat.frequency,
      until_date: repeat.untilDate ?? null,
      occurrence_count: repeat.count ?? null,
    })
    .select("id")
    .single()
  if (seriesError) throw seriesError

  const occurrences = seriesOccurrences(
    { starts_at: first.starts_at, ends_at: first.ends_at, registration_deadline: first.registration_deadline ?? null },
    repeat
  )
  const { data, error } = await supabase
    .from("events")
    .insert(occurrences.map((dates) => ({ ...first, ...dates, organization_id: organizationId, series_id: series.id })))
    .select(EVENT_COLUMNS)
    .order("starts_at")
  if (error) {
    const { error: cleanupError } = await supabase.from("event_series").delete().eq("id", series.id)
    if (cleanupError) console.error(`[${CONTEXT}] could not delete an empty series`, cleanupError)
    throw error
  }
  // The count can't see rows being inserted, so it comes back null; new events have none.
  return data.map((event) => ({ ...event, registration_count: event.registration_count ?? 0 }))
}

/**
 * Staff-only. Publishes every draft in a series that hasn't started yet, in
 * one update, as Publish Event does for a single event. The database applies
 * the same status rules to each row (guard_event_status).
 */
export async function publishEventSeries(seriesId: string): Promise<EventMutationResult<{ published: number }>> {
  if (!z.guid().safeParse(seriesId).success) return { ok: false, error: { type: "not-found" } }
  const staff = await requireStaffMembership(CONTEXT)
  if (!staff.ok) return staff

  const { data, error } = await staff.data.supabase
    .from("events")
    .update({ status: "published" })
    .eq("series_id", seriesId)
    .eq("status", "draft")
    .gt("starts_at", new Date().toISOString())
    .select("id")
  if (error) {
    if (error.code === RLS_VIOLATION) return { ok: false, error: { type: "forbidden" } }
    return { ok: false, error: backendError(CONTEXT, error) }
  }
  return { ok: true, data: { published: data.length } }
}
