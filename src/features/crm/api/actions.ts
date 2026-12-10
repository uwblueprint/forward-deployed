"use server"

import { approveOrRejectApplication, decideApplications, editApplicantMessage } from "./applicationDecisions"
import { addApplicationNote, deleteApplicationNote } from "./applicationNoteEntries"
import type { ApplicationNoteEntry, ApplicationNoteEntryResult } from "./applicationNoteEntries"
import { saveApplicationNote } from "./applicationNotes"
import type { ApplicationNoteResult } from "./applicationNotes"
import type {
  ApplicantMessageResult,
  ApplicationDecision,
  ApplicationDecisionOptions,
  ApplicationDecisionResult,
  BulkDecisionItem,
  BulkDecisionResult,
} from "./applicationDecisions"

/** Server Action wrappers so the review screen's Client Components can call these. */
export async function approveOrRejectApplicationAction(
  applicationId: string,
  decision: ApplicationDecision,
  applicantMessage?: string,
  options?: ApplicationDecisionOptions
): Promise<ApplicationDecisionResult> {
  return approveOrRejectApplication(applicationId, decision, applicantMessage, options)
}

/** Bulk Accept / Reject from the review queue. See decideApplications. */
export async function decideApplicationsAction(
  items: BulkDecisionItem[],
  decision: ApplicationDecision,
  applicantMessage?: string
): Promise<BulkDecisionResult> {
  return decideApplications(items, decision, applicantMessage)
}

export async function editApplicantMessageAction(
  applicationId: string,
  applicantMessage: string
): Promise<ApplicantMessageResult> {
  return editApplicantMessage(applicationId, applicantMessage)
}

export async function saveApplicationNoteAction(applicationId: string, note: string): Promise<ApplicationNoteResult> {
  return saveApplicationNote(applicationId, note)
}

/** Adds a note to an application's internal notes thread (admins). */
export async function addApplicationNoteAction(
  applicationId: string,
  body: string
): Promise<ApplicationNoteEntryResult<ApplicationNoteEntry>> {
  return addApplicationNote(applicationId, body)
}

/** Deletes one of the caller's own notes from a thread. */
export async function deleteApplicationNoteAction(entryId: string): Promise<ApplicationNoteEntryResult<{ id: string }>> {
  return deleteApplicationNote(entryId)
}
