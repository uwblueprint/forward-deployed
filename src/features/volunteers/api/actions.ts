"use server"

import {
  addApplicationNote,
  deleteApplicationNote,
  type ApplicationNoteEntry,
  type ApplicationNoteEntryResult,
} from "@/features/crm"
import type { Result } from "@/lib/result"
import type { UploadSlot } from "@/lib/uploads"

import type { UserName } from "../schemas/volunteerSchema"
import type { NotificationPreferences } from "../schemas/volunteerSettingsSchema"
import { deleteDraft, saveDraft, type ApplicationDraftResult } from "./applicationDrafts"
import { submitVolunteerApplication, type SubmittedApplication, type VolunteerApplicationResult } from "./applications"
import { deleteMyAccount, type DeleteAccountResult } from "./deleteAccount"
import { prepareSignedWaiverUpload, type SignedWaiverUploadError } from "./onboardingWaiver"
import { updateUserName, type UserNameResult } from "./userName"
import { getVolunteerDetails, type VolunteerDetails, type VolunteerDetailsResult } from "./volunteerDetails"
import {
  submitVolunteerOnboarding,
  updateMyOnboardingDetails,
  updateVolunteerProfile,
  type VolunteerProfileResult,
} from "./volunteerProfile"
import {
  prepareAvatarUpload,
  setMyAvatar,
  updateMyBio,
  updateMyNotificationPreferences,
  type VolunteerSettingsResult,
} from "./volunteerSettings"

// Server Action wrappers, so Client Components can call these.

/** The onboarding wizard's Basic Info and Availability, for someone with no profile yet. */
export async function submitVolunteerOnboardingAction(input: unknown): Promise<VolunteerProfileResult<{ id: string }>> {
  return submitVolunteerOnboarding(input)
}

/** The onboarding wizard's Basic Info and Availability for someone who already has a profile, and My Profile's details. */
export async function updateMyOnboardingDetailsAction(input: unknown): Promise<VolunteerProfileResult<{ id: string }>> {
  return updateMyOnboardingDetails(input)
}

/** Submits the onboarding wizard's application. */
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

/** The wizard's server-side draft of the Questions step. */
export async function saveDraftAction(responses: unknown): Promise<ApplicationDraftResult<null>> {
  return saveDraft(responses)
}

export async function deleteDraftAction(): Promise<ApplicationDraftResult<null>> {
  return deleteDraft()
}

/** Staff editing a volunteer in their organization, from the staff profile page. */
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
