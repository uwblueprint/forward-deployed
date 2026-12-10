import type { EventRoleSummary } from "../api/eventResources"

/** "3/5 filled", or "3 signed up" for a role with no limit of its own. */
export function roleFill(role: Pick<EventRoleSummary, "spots" | "filled">): string {
  return role.spots == null ? `${role.filled} signed up` : `${role.filled}/${role.spots} filled`
}

/** No spot left: only accepted (registered) volunteers count, as in enforce_role_spots. */
export function isRoleFull(role: Pick<EventRoleSummary, "spots" | "filled">): boolean {
  return role.spots != null && role.filled >= role.spots
}
