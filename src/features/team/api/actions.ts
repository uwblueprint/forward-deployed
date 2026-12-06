"use server"

import { revalidatePath } from "next/cache"

import type { AppRole } from "@/lib/adapters/types"

import { createInvitation } from "./createInvitation"
import { revokeInvitation } from "./revokeInvitation"
import { setUserRole } from "./setUserRole"

// Server Action wrappers so the Team page can call these directly.
// Revalidate the team page on success so the member/invite lists refresh.

export async function setUserRoleAction(targetUserId: string, newRole: AppRole) {
  const result = await setUserRole(targetUserId, newRole)
  if (result.ok) revalidatePath("/admin/settings/team")
  return result
}

export async function createInvitationAction(email: string, role: AppRole) {
  const result = await createInvitation(email, role)
  if (result.ok) revalidatePath("/admin/settings/team")
  return result
}

export async function revokeInvitationAction(invitationId: string) {
  const result = await revokeInvitation(invitationId)
  if (result.ok) revalidatePath("/admin/settings/team")
  return result
}
