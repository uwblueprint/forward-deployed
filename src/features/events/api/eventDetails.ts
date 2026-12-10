import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import type { Event } from "@/lib/adapters/types"
import type { CustomField } from "@/lib/customFieldAnswers"
import type { Database, Enums } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"

import { orderRegistrationQuestions } from "../utils/registrationQuestions"

export type VolunteerStatusError =
  | { type: "unauthenticated" }
  | { type: "backend"; message: string }

export type EventDetailsError =
  | { type: "unauthenticated" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type VolunteerStatusResult<T> = Result<T, VolunteerStatusError>

export type EventDetailsResult<T> = Result<T, EventDetailsError>

/** The caller's own registration for one event, if they ever registered. */
export interface MyRegistration {
  id: string
  /** "pending" waits for staff (in review, or on the waitlist); "rejected" means staff turned it down. */
  status: Enums<"registration_status">
  /** "attended" or "no_show" once staff record it; absent right after registering. */
  attendance_status?: string | null
  /** The role picked when signing up. */
  role_id?: string | null
}

/** One of the event's roles, as the sign-up form offers it. */
export interface EventRoleOption {
  id: string
  name: string
  /** Its own number of spots, or null when only the event's capacity limits it. */
  spots: number | null
  /** Volunteers registered in it. */
  taken: number
}

/** A file staff attached to the event (event_documents). Downloaded through getEventDocumentUrl. */
export interface EventDocumentItem {
  id: string
  title: string
  file_size: number | null
}

/** The waiver a volunteer signs before registering: the event's own, or else the organization's. */
export interface EventWaiver {
  source: "event" | "organization"
  /** They already uploaded a signed copy for this event. */
  signed: boolean
}

/** "Total Impact" of an event that is over: volunteers marked attended and the hours they earned. */
export interface EventImpact {
  volunteers: number
  hours: number
}

export interface EventDetails {
  event: Event
  /**
   * The organization's registration questions, then this event's own, each in
   * display order. Answers are keyed by `custom_fields.id` and checked again by registerForEvent.
   */
  questions: CustomField[]
  registration: MyRegistration | null
  /** The caller's volunteer status, or null with no volunteer profile. Only "approved" can register. */
  volunteerStatus: Enums<"volunteer_status"> | null
  /** The event's roles in display order; a volunteer picks one when the list isn't empty. */
  roles: EventRoleOption[]
  /** Attached documents, for approved volunteers only (the table's policy, and this function, leave others out). */
  documents: EventDocumentItem[]
  /** Null when neither the event nor the organization has a waiver. */
  waiver: EventWaiver | null
  /** Only once the event is over. */
  impact: EventImpact | null
  /** The organization's contact address, behind the "Hosted by" mail button. */
  contactEmail: string | null
}

// registration_count is a computed column, so it has to be asked for by name
// (same as events.ts).
const EVENT_COLUMNS = "*, registration_count, pending_count"

async function myVolunteer(supabase: SupabaseClient<Database>, userId: string) {
  return supabase.from("volunteers").select("id, status").eq("user_id", userId).maybeSingle()
}

function isOver(event: Event, now: number) {
  return event.status === "completed" || Date.parse(event.ends_at) <= now
}

/**
 * Plain server-side functions - not Server Actions. Call them from a Server
 * Component, Server Action, or Route Handler; do not add "use server" here.
 *
 * The caller's volunteer status, so the event screens can say up front that
 * a pending or rejected volunteer can't register yet. Display only - the
 * registrations RLS policy is what actually refuses them.
 */
export async function getMyVolunteerStatus(): Promise<
  VolunteerStatusResult<Enums<"volunteer_status"> | null>
> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data, error } = await myVolunteer(supabase, user.id)
  if (error) return { ok: false, error: backendError("events/eventDetails", error) }
  return { ok: true, data: data?.status ?? null }
}

/**
 * One event for the volunteer event page: the event itself, what signing up
 * asks for (questions, a role, a signed waiver), the caller's own
 * registration (so the page can offer cancel instead of register), the
 * attached documents, and the event's impact once it is over. RLS decides
 * which events are visible - a draft, another organization's event, or a
 * malformed id all come back as not-found.
 */
export async function getEventDetails(eventId: string): Promise<EventDetailsResult<EventDetails>> {
  if (!z.guid().safeParse(eventId).success) {
    return { ok: false, error: { type: "not-found" } }
  }

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("id", eventId)
    .maybeSingle()
  if (eventError) return { ok: false, error: backendError("events/eventDetails", eventError) }
  if (!event) return { ok: false, error: { type: "not-found" } }

  const over = isOver(event, Date.now())
  const [fieldsResult, volunteerResult, rolesResult, organizationResult, impactResult] = await Promise.all([
    supabase
      .from("custom_fields")
      .select("*")
      .eq("organization_id", event.organization_id)
      .eq("entity_type", "registration")
      // eventId is a checked uuid, so it is safe inside the filter text.
      .or(`event_id.is.null,event_id.eq.${eventId}`)
      .order("position"),
    myVolunteer(supabase, user.id),
    supabase
      .from("event_roles")
      .select("id, name, spots, position, role_registration_count")
      .eq("event_id", eventId)
      .order("position"),
    supabase.from("organizations").select("waiver_path, contact_email").eq("id", event.organization_id).maybeSingle(),
    over ? supabase.rpc("event_impact", { target_event_id: eventId }).maybeSingle() : null,
  ])
  const firstError =
    fieldsResult.error ?? volunteerResult.error ?? rolesResult.error ?? organizationResult.error ?? impactResult?.error
  if (firstError) return { ok: false, error: backendError("events/eventDetails", firstError) }

  const volunteer = volunteerResult.data
  const waiverSource = event.waiver_path ? "event" : organizationResult.data?.waiver_path ? "organization" : null

  let registration: MyRegistration | null = null
  let signed = false
  let documents: EventDocumentItem[] = []
  if (volunteer) {
    const [registrationResult, signedResult, documentsResult] = await Promise.all([
      supabase
        .from("registrations")
        .select("id, status, attendance_status, role_id")
        .eq("event_id", eventId)
        .eq("volunteer_id", volunteer.id)
        .maybeSingle(),
      waiverSource
        ? supabase
            .from("signed_waivers")
            .select("id")
            .eq("volunteer_id", volunteer.id)
            .eq("event_id", eventId)
            .limit(1)
        : null,
      // The documents policy shows them to approved volunteers only; nobody else needs the round trip.
      volunteer.status === "approved"
        ? supabase.from("event_documents").select("id, title, file_size").eq("event_id", eventId).order("created_at")
        : null,
    ])
    const error = registrationResult.error ?? signedResult?.error ?? documentsResult?.error
    if (error) return { ok: false, error: backendError("events/eventDetails", error) }
    registration = registrationResult.data
    signed = (signedResult?.data?.length ?? 0) > 0
    documents = documentsResult?.data ?? []
  }

  const impact = impactResult?.data
    ? { volunteers: impactResult.data.attended_count, hours: Number(impactResult.data.total_hours) }
    : null

  return {
    ok: true,
    data: {
      event,
      questions: orderRegistrationQuestions(fieldsResult.data ?? []),
      registration,
      volunteerStatus: volunteer?.status ?? null,
      roles: (rolesResult.data ?? []).map((role) => ({
        id: role.id,
        name: role.name,
        spots: role.spots,
        taken: role.role_registration_count ?? 0,
      })),
      documents,
      waiver: waiverSource ? { source: waiverSource, signed } : null,
      impact,
      contactEmail: organizationResult.data?.contact_email ?? null,
    },
  }
}
