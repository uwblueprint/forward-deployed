"use server"

import {
  addApplicationNote,
  deleteApplicationNote,
  type ApplicationNoteEntry,
  type ApplicationNoteEntryResult,
} from "@/features/crm"

import { deleteDraft, loadDraft, saveDraft } from "./applicationDrafts"
import type { ApplicationDraft, ApplicationDraftResult } from "./applicationDrafts"
import { submitVolunteerApplication } from "./applications"
import type { SubmittedApplication, VolunteerApplicationResult } from "./applications"
import { prepareSignedWaiverUpload } from "./onboardingWaiver"
import type { SignedWaiverUploadError } from "./onboardingWaiver"
import type { Result } from "@/lib/result"
import { getApplicationQuestions, getApplicationStatus } from "./applicationStatus"
import type {
  ApplicationQuestionsResult,
  ApplicationStatus,
  ApplicationStatusResult,
} from "./applicationStatus"
import type { CustomField } from "@/lib/customFieldAnswers"
import { updateUserName } from "./userName"
import type { UserNameResult } from "./userName"
import { getVolunteerDetails } from "./volunteerDetails"
import type { VolunteerDetails, VolunteerDetailsResult } from "./volunteerDetails"
import { submitVolunteerOnboarding } from "./volunteers"
import type { VolunteerOnboardingResult } from "./volunteers"
import { updateMyOnboardingDetails, updateMyVolunteerProfile, updateVolunteerProfile } from "./volunteerProfile"
import type { VolunteerProfileResult } from "./volunteerProfile"
import type { UserName } from "../schemas/volunteerSchema"
import { deleteMyAccount } from "./deleteAccount"
import type { DeleteAccountResult } from "./deleteAccount"
import {
  prepareAvatarUpload,
  setMyAvatar,
  updateMyBio,
  updateMyNotificationPreferences,
} from "./volunteerSettings"
import type { VolunteerSettingsResult } from "./volunteerSettings"
import type { UploadSlot } from "@/lib/uploads"
import type { NotificationPreferences } from "../schemas/volunteerSettingsSchema"

/** Server Action wrapper so the Client Component form can call this directly. */
export async function submitVolunteerOnboardingAction(
  input: unknown
): Promise<VolunteerOnboardingResult<{ id: string }>> {
  return submitVolunteerOnboarding(input)
}

/** Server Action wrapper so the onboarding wizard can call this directly. */
export async function submitVolunteerApplicationAction(
  responses: unknown = {},
  resumePath?: unknown,
  agreedToTerms?: unknown,
  resumeFile?: unknown,
  signedWaiver?: unknown
): Promise<VolunteerApplicationResult<SubmittedApplication>> {
  return submitVolunteerApplication(responses, resumePath, agreedToTerms, resumeFile, signedWaiver)
}

/** Onboarding's waiver row: signs a one-time upload of the applicant's signed copy. */
export async function prepareSignedWaiverUploadAction(
  input: unknown
): Promise<Result<UploadSlot, SignedWaiverUploadError>> {
  return prepareSignedWaiverUpload(input)
}

/**
 * Server Action wrapper so a Client Component can call this directly. Not
 * wired into any status screen yet - see getApplicationStatus's doc comment.
 */
export async function getApplicationStatusAction(): Promise<
  ApplicationStatusResult<ApplicationStatus | null>
> {
  return getApplicationStatus()
}

/** Server Action wrapper so a Client or Server Component can call this directly. */
export async function getApplicationQuestionsAction(): Promise<ApplicationQuestionsResult<CustomField[]>> {
  return getApplicationQuestions()
}

/**
 * Server Action wrappers so a Client Component can call these directly. Not
 * wired into the onboarding wizard's existing localStorage draft yet - see
 * applicationDrafts.ts's doc comment.
 */
export async function saveDraftAction(responses: unknown): Promise<ApplicationDraftResult<null>> {
  return saveDraft(responses)
}

export async function loadDraftAction(): Promise<ApplicationDraftResult<ApplicationDraft | null>> {
  return loadDraft()
}

export async function deleteDraftAction(): Promise<ApplicationDraftResult<null>> {
  return deleteDraft()
}

/**
 * Server Action wrapper so a Client Component can call this directly. Not
 * wired into any profile-edit screen yet - see updateMyVolunteerProfile's
 * doc comment.
 */
export async function updateMyVolunteerProfileAction(
  input: unknown
): Promise<VolunteerProfileResult<{ id: string }>> {
  return updateMyVolunteerProfile(input)
}

/** The onboarding wizard's Basic Info and Availability steps, for someone who already has a profile. */
export async function updateMyOnboardingDetailsAction(input: unknown): Promise<VolunteerProfileResult<{ id: string }>> {
  return updateMyOnboardingDetails(input)
}

/**
 * Server Action wrapper for staff editing a volunteer in their organization,
 * used by the staff profile page. See updateVolunteerProfile's doc comment.
 */
export async function updateVolunteerProfileAction(
  volunteerId: string,
  input: unknown
): Promise<VolunteerProfileResult<{ id: string }>> {
  return updateVolunteerProfile(volunteerId, input)
}

/** Staff-only: one volunteer with their latest application and event history. */
export async function getVolunteerDetailsAction(
  volunteerId: string
): Promise<VolunteerDetailsResult<VolunteerDetails>> {
  return getVolunteerDetails(volunteerId)
}

/** Admin-only: adds an internal note to a volunteer's application, from their profile. */
export async function addVolunteerApplicationNoteAction(
  applicationId: string,
  body: string
): Promise<ApplicationNoteEntryResult<ApplicationNoteEntry>> {
  return addApplicationNote(applicationId, body)
}

/** Deletes one of your own internal notes, from a volunteer's profile. */
export async function deleteVolunteerApplicationNoteAction(
  entryId: string
): Promise<ApplicationNoteEntryResult<{ id: string }>> {
  return deleteApplicationNote(entryId)
}

/** Renames a user: yourself, or anyone in your organization if you're an admin. */
export async function updateUserNameAction(userId: string, input: unknown): Promise<UserNameResult<UserName>> {
  return updateUserName(userId, input)
}

/** Settings > Personal information: signs a one-time upload of a new avatar image. */
export async function prepareAvatarUploadAction(input: unknown): Promise<VolunteerSettingsResult<UploadSlot>> {
  return prepareAvatarUpload(input)
}

/** Settings > Personal information: makes an uploaded image your avatar, or removes it (null). */
export async function setMyAvatarAction(path: unknown): Promise<VolunteerSettingsResult<{ avatarPath: string | null }>> {
  return setMyAvatar(path)
}

/** Settings > Personal information: your one-line bio. */
export async function updateMyBioAction(bio: unknown): Promise<VolunteerSettingsResult<{ bio: string | null }>> {
  return updateMyBio(bio)
}

/** Settings > Email notifications. */
export async function updateMyNotificationPreferencesAction(
  input: unknown
): Promise<VolunteerSettingsResult<NotificationPreferences>> {
  return updateMyNotificationPreferences(input)
}

/** Settings > Account: deletes your own account, then signs you out. */
export async function deleteMyAccountAction(confirmation: unknown): Promise<DeleteAccountResult> {
  return deleteMyAccount(confirmation)
}
