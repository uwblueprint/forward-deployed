import type { EventRegistrationsError } from "../api/eventRegistrations"
import type { EventTransitionError } from "../api/eventLifecycle"
import type { EventMutationError } from "../api/manageEvents"
import type { EventBlastsError } from "../api/eventBlasts"
import type { EventCancellationError } from "../api/registrations"
import type { RegistrationReviewError } from "../api/registrationReview"
import type { AddVolunteerError } from "../api/staffRegistrations"

const SIGNED_OUT = "Your session ended. Sign in again and retry."
const NOT_STAFF = "Only admins and managers can do this."
const GONE = "This event no longer exists. Go back to the events list."
const FAILED = "Something went wrong. Try again."

/** A sentence for a failed create or edit that isn't about one field. */
export function eventSaveErrorMessage(error: EventMutationError): string {
  switch (error.type) {
    case "validation":
      return "Check the highlighted fields."
    case "unauthenticated":
      return SIGNED_OUT
    case "forbidden":
      return NOT_STAFF
    case "not-found":
      return GONE
    case "backend":
      return FAILED
  }
}

export function eventStatusErrorMessage(error: EventTransitionError): string {
  switch (error.type) {
    case "invalid-transition":
      return `${error.reason}.`
    case "conflict":
      return "Someone else just changed this event. Close this and check its current status."
    case "validation":
      return FAILED
    case "unauthenticated":
      return SIGNED_OUT
    case "forbidden":
      return NOT_STAFF
    case "not-found":
      return GONE
    case "backend":
      return FAILED
  }
}

export function attendanceErrorMessage(error: EventRegistrationsError): string {
  switch (error.type) {
    case "attendance-not-allowed":
      return error.reason === "event-not-started"
        ? "Attendance can be recorded once the event has started."
        : "This volunteer cancelled their sign-up, so attendance can't be recorded."
    case "hours-not-allowed":
      return "Hours can only be set for someone marked Attended. Refresh the page to see their attendance."
    case "validation":
      return FAILED
    case "unauthenticated":
      return SIGNED_OUT
    case "forbidden":
      return NOT_STAFF
    case "not-found":
      return "That sign-up no longer exists. Refresh the page."
    case "backend":
      return FAILED
  }
}

export function addVolunteerErrorMessage(error: AddVolunteerError): string {
  switch (error.type) {
    case "already-registered":
      return "This volunteer is already signed up."
    case "full":
      return "This event is full. Raise its capacity with Edit Event to add more people."
    case "role-full":
      return "That role is full. Choose another role, or give it more spots with Edit Event."
    case "role-not-found":
      return "That role is no longer part of this event. Close this and try again."
    case "file-required":
      return `This event asks volunteers to upload a file ("${error.question}"), which only they can do. Ask them to sign up themselves.`
    case "not-approved":
      return "Only approved volunteers can be signed up."
    case "volunteer-not-found":
      return "That volunteer no longer exists. Close this and try again."
    case "event-closed":
      return error.status === "draft"
        ? "Publish this event before signing volunteers up."
        : `This event is ${error.status}, so no one can be added.`
    case "validation":
      return "Check the highlighted answers."
    case "unauthenticated":
      return SIGNED_OUT
    case "forbidden":
      return NOT_STAFF
    case "not-found":
      return GONE
    case "backend":
      return FAILED
  }
}

/** A staff member cancelling someone's sign-up from the roster. */
export function staffCancellationErrorMessage(error: EventCancellationError): string {
  switch (error.type) {
    case "attendance-recorded":
      return "Attendance is already recorded for this volunteer, so their sign-up can't be cancelled."
    case "not-found":
      return "That sign-up no longer exists. Refresh the page."
    case "not-eligible":
      return "This sign-up can't be cancelled any more. Refresh the page to see why."
    case "unauthenticated":
      return SIGNED_OUT
    case "backend":
      return FAILED
  }
}

/** Accepting, rejecting or changing the role of a sign-up from the manage page. */
export function registrationReviewErrorMessage(error: RegistrationReviewError): string {
  switch (error.type) {
    case "event-closed":
      return error.status === "draft"
        ? "Publish this event before accepting anyone."
        : `This event is ${error.status}, so no one can be accepted.`
    case "role-full":
      return "That role is full. Choose another role, or give it more spots with Edit Event."
    case "not-found":
      return "That sign-up or role no longer exists. Refresh the page."
    case "validation":
      return FAILED
    case "unauthenticated":
      return SIGNED_OUT
    case "forbidden":
      return NOT_STAFF
    case "backend":
      return FAILED
  }
}

/** Sending a blast from the Blasts tab. */
export function blastErrorMessage(error: EventBlastsError): string {
  switch (error.type) {
    case "no-recipients":
      return "No one in this audience can be emailed yet. Choose another audience."
    case "validation":
      return "Check the subject and the message."
    case "unauthenticated":
      return SIGNED_OUT
    case "forbidden":
      return NOT_STAFF
    case "not-found":
      return GONE
    case "backend":
      return FAILED
  }
}
