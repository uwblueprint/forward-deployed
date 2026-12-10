import { z } from "zod"

import { getUserRole } from "@/features/auth"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"
import { backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"

export type EventResourcesError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type EventResourcesResult<T> = Result<T, EventResourcesError>

/** One of an event's roles and how many registered volunteers hold it. */
export type EventRoleSummary = {
  id: string
  name: string
  /** Null: no limit of its own. */
  spots: number | null
  filled: number
}

/** A file staff attached to the event. Opened through the staff document link, never by its path. */
export type EventDocumentSummary = {
  id: string
  title: string
  /** The stored file's type, from its generated name: "pdf", "docx". */
  extension: string | null
  fileSize: number | null
}

export type SeriesFrequency = "daily" | "weekly" | "biweekly" | "monthly"

/** The neighbouring dates of an event in a series, for the manage page's previous/next links. */
export type SeriesOccurrence = { id: string; starts_at: string; ends_at: string }

export type EventSeriesSummary = {
  frequency: SeriesFrequency
  untilDate: string | null
  occurrenceCount: number | null
  /** 1-based place of this event among the series' events, by start time. */
  position: number
  total: number
  previous: SeriesOccurrence | null
  next: SeriesOccurrence | null
}

export type EventResources = {
  roles: EventRoleSummary[]
  documents: EventDocumentSummary[]
  /** Null when the event isn't part of a series. */
  series: EventSeriesSummary | null
}

const FREQUENCIES: SeriesFrequency[] = ["daily", "weekly", "biweekly", "monthly"]

function extensionOf(path: string): string | null {
  return /\.([a-z0-9]{1,8})$/i.exec(path)?.[1]?.toLowerCase() ?? null
}

/**
 * Plain server-side function - not a Server Action. Call it from a Server
 * Component; do not add "use server" to this file.
 *
 * Staff-only. What the manage page shows beside the roster, read-only: the
 * event's roles with how full each is (role_registration_count), its attached
 * documents, and its place in a series. The create form writes all of these;
 * RLS scopes every read to the caller's organization.
 */
export async function getEventResources(eventId: string): Promise<EventResourcesResult<EventResources>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false, error: { type: "forbidden" } }

  if (!z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, series_id")
    .eq("id", eventId)
    .maybeSingle()
  if (eventError) return { ok: false, error: backendError("events/eventResources", eventError) }
  if (!event) return { ok: false, error: { type: "not-found" } }

  const [roles, documents, series, siblings] = await Promise.all([
    supabase
      .from("event_roles")
      .select("id, name, spots, position, role_registration_count")
      .eq("event_id", eventId)
      .order("position")
      .order("name"),
    supabase
      .from("event_documents")
      .select("id, title, storage_path, file_size, created_at")
      .eq("event_id", eventId)
      .order("created_at")
      .order("id"),
    event.series_id
      ? supabase
          .from("event_series")
          .select("id, frequency, until_date, occurrence_count")
          .eq("id", event.series_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    event.series_id
      ? supabase
          .from("events")
          .select("id, starts_at, ends_at")
          .eq("series_id", event.series_id)
          .order("starts_at")
          .order("id")
      : Promise.resolve({ data: [] as SeriesOccurrence[], error: null }),
  ])
  const failed = roles.error ?? documents.error ?? series.error ?? siblings.error
  if (failed) return { ok: false, error: backendError("events/eventResources", failed) }

  let seriesSummary: EventSeriesSummary | null = null
  const occurrences = siblings.data ?? []
  const index = occurrences.findIndex((occurrence) => occurrence.id === eventId)
  const frequency = FREQUENCIES.find((value) => value === series.data?.frequency)
  if (series.data && frequency && index >= 0) {
    seriesSummary = {
      frequency,
      untilDate: series.data.until_date,
      occurrenceCount: series.data.occurrence_count,
      position: index + 1,
      total: occurrences.length,
      previous: occurrences[index - 1] ?? null,
      next: occurrences[index + 1] ?? null,
    }
  }

  return {
    ok: true,
    data: {
      roles: (roles.data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        spots: row.spots,
        filled: row.role_registration_count ?? 0,
      })),
      documents: (documents.data ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        extension: extensionOf(row.storage_path),
        fileSize: row.file_size,
      })),
      series: seriesSummary,
    },
  }
}
