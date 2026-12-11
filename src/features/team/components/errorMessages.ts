import type { CreateInvitationReason } from "../api/createInvitation"
import type { RevokeInvitationReason } from "../api/revokeInvitation"
import type { SetUserRoleReason } from "../api/setUserRole"

type CommonReason = "forbidden" | "unauthenticated" | "backend"

/** A sentence for errors that aren't about one field. */
export const VALIDATION_FALLBACK_MESSAGE = "Check the highlighted fields."

function commonMessage(reason: CommonReason): string {
  switch (reason) {
    case "forbidden":
      return "Only admins can do this."
    case "unauthenticated":
      return "Your session ended. Sign in again."
    case "backend":
      return "Something went wrong. Try again."
  }
}

export function setUserRoleErrorMessage(reason: SetUserRoleReason | "unauthenticated"): string {
  switch (reason) {
    case "self":
      return "You can't change your own role."
    case "not-found":
      return "That member is no longer in your organization. Refresh the page."
    default:
      return commonMessage(reason)
  }
}

export function createInvitationErrorMessage(reason: CreateInvitationReason | "unauthenticated"): string {
  switch (reason) {
    case "already-member":
      return "That person is already a member."
    default:
      return commonMessage(reason)
  }
}

export function revokeInvitationErrorMessage(reason: RevokeInvitationReason | "unauthenticated"): string {
  switch (reason) {
    case "not-found":
      return "That invite is no longer active. Refresh the page."
    default:
      return commonMessage(reason)
  }
}
