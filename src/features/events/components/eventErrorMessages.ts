import type { EventRegistrationsError } from "../api/eventRegistrations"
import type { EventTransitionError } from "../api/eventLifecycle"
import type { EventMutationError } from "../api/manageEvents"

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
