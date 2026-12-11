import { requireRole } from "@/features/auth"
import {
  getVolunteersLastActive,
  listVolunteerAnswers,
  type LastActiveByVolunteer,
  type VolunteerAnswers,
} from "@/features/volunteers"
import { getUserRole } from "@/lib/user-role"
import { volunteerRepo, type VolunteerWithUser } from "@/lib/adapters"

type DirectoryData =
  | {
      ok: true
      volunteers: VolunteerWithUser[]
      answers: VolunteerAnswers | undefined
      lastActive: LastActiveByVolunteer | undefined
      canInvite: boolean
    }
  | { ok: false }

/** What the directory needs, for the CRM home and the directory page alike. Server only. */
export async function loadDirectory(): Promise<DirectoryData> {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  // RLS still scopes rows to the caller's organization.
  const user = await requireRole(["admin", "manager"])

  const [role, volunteers, answers, lastActive] = await Promise.all([
    getUserRole(user),
    volunteerRepo.getAllWithUser().catch((error: unknown) => {
      console.error("Failed to load volunteers", error)
      return null
    }),
    listVolunteerAnswers(),
    getVolunteersLastActive(),
  ])
  if (!volunteers) return { ok: false }

  // Without answers the Filters menu just has no "Custom fields"; the list still works.
  if (!answers.ok) console.error("Failed to load application answers", answers.error)
  // Without it the Last Active column shows a dash.
  if (!lastActive.ok) console.error("Failed to load last active dates", lastActive.error)

  return {
    ok: true,
    volunteers,
    answers: answers.ok ? answers.data : undefined,
    lastActive: lastActive.ok ? lastActive.data : undefined,
    // Adding a volunteer means inviting them, which only admins can do.
    canInvite: role === "admin",
  }
}
