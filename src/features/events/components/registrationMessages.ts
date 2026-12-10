// Friendly copy for registration outcomes. Never show a backend message.
import type { Enums } from "@/lib/supabase/database.types"

import type { EventCancellationError, EventRegistrationError } from "../api/registrations"

export const GENERIC_ERROR = "Something went wrong. Please try again."

export const NOT_ELIGIBLE_NEUTRAL =
  "You can't register for this event right now. Refresh the page to see its latest status."

/** Why this volunteer can't register yet, or null if they're approved. */
export function ineligibleMessage(status: Enums<"volunteer_status"> | null): string | null {
  switch (status) {
    case "approved":
      return null
    case "pending":
      return "Your volunteer application is still under review. You can register for events once it's approved."
    case "rejected":
      return "Only approved volunteers can register for events."
    default:
      return "Finish your volunteer application to register for events."
  }
}

/**
 * Where a volunteer who can't register yet goes next, or null if they're
 * approved. A rejected volunteer reopens the application wizard straight away
 * ("Apply Again" on the rejection screen does the same); anyone else gets
 * /volunteers/onboarding, which shows their application's status or the wizard.
 */
export function applicationLink(status: Enums<"volunteer_status"> | null): { label: string; href: string } | null {
  switch (status) {
    case "approved":
      return null
    case "rejected":
      return { label: "Apply Again", href: "/volunteers/onboarding?reapply=1" }
    case "pending":
      return { label: "View your application", href: "/volunteers/onboarding" }
    default:
      return { label: "Finish your application", href: "/volunteers/onboarding" }
  }
}

export function registrationErrorMessage(
  error: EventRegistrationError,
  volunteerStatus: Enums<"volunteer_status"> | null
): string {
  switch (error.type) {
    case "unauthenticated":
      return "Your session has expired. Sign in again to register."
    case "no-profile":
      return "Finish your volunteer application to register for events."
    case "event-not-found":
      return "This event is no longer available."
    case "already-registered":
      return "You're already registered for this event."
    case "already-pending":
      return "You've already signed up for this event. It's waiting for staff to review."
    case "rejected":
      return "Your sign-up for this event wasn't accepted, so it can't be sent again."
    case "full":
      return "Sorry, this event just filled up."
    case "role-full":
      return "That role just filled up. Choose another role and try again."
    case "waiver-required":
      return "Upload your signed waiver to finish registering."
    case "not-eligible":
      // RLS refused without saying why (approval, event closed, ...). Only
      // name a cause we already know from the volunteer's status.
      return ineligibleMessage(volunteerStatus) ?? NOT_ELIGIBLE_NEUTRAL
    case "validation":
      return "Check your answers and try again."
    default:
      return GENERIC_ERROR
  }
}

export function cancellationErrorMessage(error: EventCancellationError): string {
  switch (error.type) {
    case "unauthenticated":
      return "Your session has expired. Sign in again to cancel."
    case "not-found":
      return "We couldn't find your registration. Refresh the page and try again."
    case "not-eligible":
      return "This registration can't be cancelled anymore."
    case "attendance-recorded":
      return "Your attendance for this event has already been recorded, so this registration can't be cancelled. Contact the organizer if that's a mistake."
    default:
      return GENERIC_ERROR
  }
}
