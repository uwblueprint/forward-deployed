import { z } from "zod"

import { getUserRole } from "@/features/auth"
import { sendEmail } from "@/lib/email"
import { RLS_VIOLATION } from "@/lib/pg-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"
import { backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"

import { sendBlastSchema } from "../schemas/blastSchema"
import { blastRecipients, type BlastAudience } from "../utils/blastAudience"

export type EventBlastsError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "not-found" }
  /** Nobody in the chosen audience has an address to send to. */
  | { type: "no-recipients" }
  | { type: "backend"; message: string }

export type EventBlastsResult<T> = Result<T, EventBlastsError>

/** What happened to a blast: the database's event_blasts_delivery_status_check. */
export type BlastDeliveryStatus = "queued" | "sent" | "not_configured" | "failed"

export type EventBlast = {
  id: string
  subject: string
  body: string
  audience: string
  created_at: string
  sent_at: string | null
  recipient_count: number | null
  delivery_status: string
  /** Our own words for a failed delivery; never the provider's. */
  error: string | null
  /** Null when the sender's account was removed. */
  sender: { first_name: string | null; last_name: string | null } | null
}

const BLAST_COLUMNS =
  "id, subject, body, audience, created_at, sent_at, recipient_count, delivery_status, error, sender:users!event_blasts_sent_by_fkey(first_name, last_name)"

async function staffSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false as const, error: { type: "forbidden" as const } }
  return { ok: true as const, supabase }
}

/**
 * Plain server-side functions - not Server Actions. Call them from a Server
 * Component, Server Action or Route Handler; do not add "use server" here.
 *
 * Staff-only. An event's blasts, newest first (the Blasts tab's history).
 * RLS shows only blasts of the caller's organization's events.
 */
export async function getEventBlasts(eventId: string): Promise<EventBlastsResult<EventBlast[]>> {
  const session = await staffSession()
  if (!session.ok) return session

  if (!z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }

  const { data, error } = await session.supabase
    .from("event_blasts")
    .select(BLAST_COLUMNS)
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .order("id")
  if (error) return { ok: false, error: backendError("events/eventBlasts", error) }
  return { ok: true, data }
}

export type { SendBlastInput } from "../schemas/blastSchema"

export type SentBlast = {
  id: string
  /** sent, or not_configured when no email provider is set up, or failed. */
  deliveryStatus: BlastDeliveryStatus
  recipients: number
}

/**
 * Staff-only. Sends a blast to an audience of the event's roster: saves it
 * (the database stamps the sender), hands it to the email sender, and records
 * what happened with record_blast_delivery. With no email provider
 * configured nothing is emailed and the blast is recorded as not_configured,
 * so the history says so rather than claiming it went out.
 */
export async function sendEventBlast(eventId: string, input: unknown): Promise<EventBlastsResult<SentBlast>> {
  if (!z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }
  const parsed = sendBlastSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }
  const { subject, body, audience } = parsed.data

  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  const { data: event, error: eventError } = await supabase.from("events").select("id").eq("id", eventId).maybeSingle()
  if (eventError) return { ok: false, error: backendError("events/eventBlasts", eventError) }
  if (!event) return { ok: false, error: { type: "not-found" } }

  const { data: signUps, error: rosterError } = await supabase
    .from("registrations")
    .select("status, attendance_status, volunteer:volunteers(user:users(email))")
    .eq("event_id", eventId)
    .in("status", ["registered", "pending"])
  if (rosterError) return { ok: false, error: backendError("events/eventBlasts", rosterError) }

  const to = blastRecipients(
    audience,
    signUps.map((signUp) => ({ ...signUp, email: signUp.volunteer?.user?.email }))
  )
  if (to.length === 0) return { ok: false, error: { type: "no-recipients" } }

  const { data: blast, error: insertError } = await supabase
    .from("event_blasts")
    .insert({ event_id: eventId, subject, body, audience })
    .select("id")
    .single()
  if (insertError) {
    if (insertError.code === RLS_VIOLATION) return { ok: false, error: { type: "forbidden" } }
    return { ok: false, error: backendError("events/eventBlasts", insertError) }
  }

  const delivery = await sendEmail({ to, subject, text: body })
  const deliveryStatus: BlastDeliveryStatus = delivery.ok ? "sent" : delivery.reason
  const recipients = delivery.ok ? delivery.sent : to.length

  const { error: recordError } = await supabase.rpc("record_blast_delivery", {
    target_blast_id: blast.id,
    outcome: deliveryStatus,
    recipients,
    ...(!delivery.ok && delivery.reason === "failed" && { error_message: delivery.message }),
  })
  if (recordError) return { ok: false, error: backendError("events/eventBlasts", recordError) }

  return { ok: true, data: { id: blast.id, deliveryStatus, recipients } }
}

export type { BlastAudience }
