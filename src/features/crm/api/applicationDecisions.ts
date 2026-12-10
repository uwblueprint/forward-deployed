import { z } from "zod"

import type { Enums } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import { RLS_VIOLATION } from "@/lib/pg-errors"

export type ApplicationDecision = "approved" | "rejected"

export type ApplicationDecisionError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "not-allowed" }
  | { type: "not-found" }
  | { type: "already-decided" }
  | { type: "not-latest" }
  | { type: "backend"; message: string }

export type ApplicationDecisionResult =
  | { ok: true; data: { status: ApplicationDecision } }
  | { ok: false; error: ApplicationDecisionError }

export interface ApplicationDecisionOptions {
  /** The status the reviewer saw. Pass the current decision to change it. */
  expectedStatus?: Enums<"volunteer_status">
  /** Admin-only internal note, saved with the decision. Replaces any earlier note; blank leaves it alone. */
  note?: string
}

const decisionSchema = z.object({
  applicationId: z.guid(),
  decision: z.enum(["approved", "rejected"]),
  applicantMessage: z.string().max(2000).optional(),
  expectedStatus: z.enum(["pending", "approved", "rejected"]),
  note: z.string().max(5000).optional(),
})

// SQLSTATEs public.decide_application raises (see
// supabase/migrations/20261118014015_decide_application.sql).
const ERROR_TYPES: Partial<Record<string, "not-allowed" | "not-found" | "not-latest" | "already-decided">> = {
  [RLS_VIOLATION]: "not-allowed", // not staff in that organization, their own application, or a manager writing a note
  P0002: "not-found", // no such application in the caller's organization
  "55000": "not-latest", // the volunteer has applied again since
  "22023": "already-decided", // repeated, or someone changed it since the reviewer looked
}

/**
 * Plain server-side function - not a Server Action. Call it from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Approves or rejects an application. Admins and managers decide
 * applications in their organization. A decision only applies if the
 * application still has the status the reviewer saw, which is pending unless
 * `expectedStatus` says otherwise, so nobody overturns a decision they
 * haven't seen. To fix a mistake, pass the current status, e.g.
 * `approveOrRejectApplication(id, "approved", undefined, { expectedStatus: "rejected" })`.
 *
 * The database checks permissions, records who decided and when, keeps the
 * volunteer's status in sync, fills in the organization's default message
 * when a rejection has none, and clears the message on approval. This
 * function checks the input and translates the outcome into a typed result.
 */
export async function approveOrRejectApplication(
  applicationId: string,
  decision: ApplicationDecision,
  applicantMessage?: string,
  options?: ApplicationDecisionOptions
): Promise<ApplicationDecisionResult> {
  const parsed = decisionSchema.safeParse({
    applicationId,
    decision,
    // Approval clears the message, so a leftover one is ignored.
    applicantMessage: decision === "rejected" ? applicantMessage : undefined,
    expectedStatus: options?.expectedStatus ?? "pending",
    note: options?.note,
  })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { error } = await supabase.rpc("decide_application", {
    target_application_id: parsed.data.applicationId,
    decision: parsed.data.decision,
    message: parsed.data.applicantMessage,
    expected_status: parsed.data.expectedStatus,
    note: parsed.data.note,
  })

  if (error) {
    const type = ERROR_TYPES[error.code]
    return { ok: false, error: type ? { type } : backendError("crm/applicationDecisions", error) }
  }

  return { ok: true, data: { status: parsed.data.decision } }
}

/** One application to decide in a batch, with the status the reviewer saw. */
export interface BulkDecisionItem {
  applicationId: string
  expectedStatus: Enums<"volunteer_status">
}

/** How one application in a batch went. */
export type BulkDecisionOutcome =
  | { applicationId: string; ok: true }
  | { applicationId: string; ok: false; error: ApplicationDecisionError }

export type BulkDecisionError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }

export type BulkDecisionResult =
  | { ok: true; data: { status: ApplicationDecision; outcomes: BulkDecisionOutcome[] } }
  | { ok: false; error: BulkDecisionError }

/** Enough for any page of the queue a reviewer can tick through at once. */
export const BULK_DECISION_LIMIT = 200

const bulkSchema = z.object({
  items: z
    .array(z.object({ applicationId: z.guid(), expectedStatus: z.enum(["pending", "approved", "rejected"]) }))
    .min(1, "Choose at least one application.")
    .max(BULK_DECISION_LIMIT, `Choose at most ${BULK_DECISION_LIMIT} applications at a time.`)
    .refine((items) => new Set(items.map((item) => item.applicationId)).size === items.length, {
      message: "Each application can only be listed once.",
    }),
  decision: z.enum(["approved", "rejected"]),
  applicantMessage: z.string().max(2000).optional(),
})

/**
 * Plain server-side function - not a Server Action.
 *
 * Accepts or rejects several applications with one message, for the bulk
 * Accept / Reject on the review queue. Each application goes through
 * approveOrRejectApplication on its own, so every rule of a single decision
 * applies to each one (staff only, never your own, only the latest, only if
 * it still has the status the reviewer saw). One failing never stops the
 * rest: the result says how each one went, in the order given. They run one
 * after another so two decisions about the same volunteer can't race.
 */
export async function decideApplications(
  items: BulkDecisionItem[],
  decision: ApplicationDecision,
  applicantMessage?: string
): Promise<BulkDecisionResult> {
  const parsed = bulkSchema.safeParse({
    items,
    decision,
    applicantMessage: decision === "rejected" ? applicantMessage : undefined,
  })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const { user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const outcomes: BulkDecisionOutcome[] = []
  for (const item of parsed.data.items) {
    const result = await approveOrRejectApplication(item.applicationId, parsed.data.decision, parsed.data.applicantMessage, {
      expectedStatus: item.expectedStatus,
    })
    outcomes.push(
      result.ok ? { applicationId: item.applicationId, ok: true } : { applicationId: item.applicationId, ok: false, error: result.error }
    )
  }

  return { ok: true, data: { status: parsed.data.decision, outcomes } }
}

export type ApplicantMessageError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "not-allowed" }
  | { type: "not-found" }
  | { type: "not-rejected" }
  | { type: "backend"; message: string }

export type ApplicantMessageResult =
  | { ok: true; data: { applicantMessage: string | null } }
  | { ok: false; error: ApplicantMessageError }

const messageSchema = z.object({
  applicationId: z.guid(),
  applicantMessage: z.string().max(2000),
})

// SQLSTATEs public.edit_applicant_message raises (same migration).
const MESSAGE_ERROR_TYPES: Partial<Record<string, "not-allowed" | "not-found" | "not-rejected">> = {
  [RLS_VIOLATION]: "not-allowed",
  P0002: "not-found",
  "22023": "not-rejected",
}

/**
 * Fixes the message on a rejected application without deciding it again.
 * Same rules as approveOrRejectApplication for who can do it. A blank message
 * uses the organization's default; the saved message is returned.
 */
export async function editApplicantMessage(
  applicationId: string,
  applicantMessage: string
): Promise<ApplicantMessageResult> {
  const parsed = messageSchema.safeParse({ applicationId, applicantMessage })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { data, error } = await supabase.rpc("edit_applicant_message", {
    target_application_id: parsed.data.applicationId,
    message: parsed.data.applicantMessage,
  })

  if (error) {
    const type = MESSAGE_ERROR_TYPES[error.code]
    return { ok: false, error: type ? { type } : backendError("crm/applicationDecisions", error) }
  }

  return { ok: true, data: { applicantMessage: data.applicant_message } }
}
