import { getUserRole, requireRole } from "@/features/auth"
import { listVolunteerAnswers, type VolunteerAnswers } from "@/features/volunteers"
import { volunteerRepo, type VolunteerWithUser } from "@/lib/adapters"

export type DirectoryData =
  | { ok: true; volunteers: VolunteerWithUser[]; answers: VolunteerAnswers | undefined; canInvite: boolean }
  | { ok: false }

/** What the directory needs, for the CRM home and the directory page alike. Server only. */
export async function loadDirectory(): Promise<DirectoryData> {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  // RLS still scopes rows to the caller's organization.
  const user = await requireRole(["admin", "manager"])

  const [role, volunteers, answers] = await Promise.all([
    getUserRole(user),
    volunteerRepo.getAllWithUser().catch((error: unknown) => {
      console.error("Failed to load volunteers", error)
      return null
    }),
    listVolunteerAnswers(),
  ])
  if (!volunteers) return { ok: false }

  // Without answers the Filters menu just has no "Custom fields"; the list still works.
  if (!answers.ok) console.error("Failed to load application answers", answers.error)

  return {
    ok: true,
    volunteers,
    answers: answers.ok ? answers.data : undefined,
    // Adding a volunteer means inviting them, which only admins can do.
    canInvite: role === "admin",
  }
}
