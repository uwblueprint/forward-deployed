"use server"

import { revalidatePath } from "next/cache"

import type { AppRole } from "@/lib/adapters/types"

import { createInvitation } from "./createInvitation"
import { revokeInvitation } from "./revokeInvitation"
import { setUserRole } from "./setUserRole"

// Server Action wrappers so the Team page can call these directly. A success
// revalidates the page so the member and invite lists refresh.
function revalidated<T extends { ok: boolean }>(result: T): T {
  if (result.ok) revalidatePath("/admin/settings/team")
  return result
}

export async function setUserRoleAction(targetUserId: string, newRole: AppRole) {
  return revalidated(await setUserRole(targetUserId, newRole))
}

export async function createInvitationAction(email: string, role: AppRole) {
  return revalidated(await createInvitation(email, role))
}

export async function revokeInvitationAction(invitationId: string) {
  return revalidated(await revokeInvitation(invitationId))
}
