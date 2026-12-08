"use server"

import { deleteDraft, loadDraft, saveDraft } from "./applicationDrafts"
import type { ApplicationDraft, ApplicationDraftResult } from "./applicationDrafts"
import { submitVolunteerApplication } from "./applications"
import type { VolunteerApplicationResult } from "./applications"
import { getApplicationQuestions, getApplicationStatus } from "./applicationStatus"
import type {
  ApplicationQuestionsResult,
  ApplicationStatus,
  ApplicationStatusResult,
} from "./applicationStatus"
import type { CustomField } from "@/lib/customFieldAnswers"
import { getMyProfile } from "./myProfile"
import type { MyProfile, MyProfileResult } from "./myProfile"
import { updateUserName } from "./userName"
import type { UserNameResult } from "./userName"
import { getVolunteerDetails } from "./volunteerDetails"
import type { VolunteerDetails, VolunteerDetailsResult } from "./volunteerDetails"
import { submitVolunteerOnboarding } from "./volunteers"
import type { VolunteerOnboardingResult } from "./volunteers"
import { updateMyOnboardingDetails, updateMyVolunteerProfile, updateVolunteerProfile } from "./volunteerProfile"
import type { VolunteerProfileResult } from "./volunteerProfile"
import type { UserName } from "../schemas/volunteerSchema"

/** Server Action wrapper so the Client Component form can call this directly. */
export async function submitVolunteerOnboardingAction(
  input: unknown
): Promise<VolunteerOnboardingResult<{ id: string }>> {
  return submitVolunteerOnboarding(input)
}

/** Server Action wrapper so the onboarding wizard can call this directly. */
export async function submitVolunteerApplicationAction(
  responses: unknown = {},
  resumePath?: unknown
): Promise<VolunteerApplicationResult<{ id: string }>> {
  return submitVolunteerApplication(responses, resumePath)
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

/** Renames a user: yourself, or anyone in your organization if you're an admin. */
export async function updateUserNameAction(userId: string, input: unknown): Promise<UserNameResult<UserName>> {
  return updateUserName(userId, input)
}

export async function getMyProfileAction(): Promise<MyProfileResult<MyProfile>> {
  return getMyProfile()
}
