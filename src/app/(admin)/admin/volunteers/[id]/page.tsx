import { ErrorState, LoadingState } from "@/components/common/states"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { requireRole } from "@/features/auth"
import { getVolunteerDetails, VolunteerProfile } from "@/features/volunteers"
import { getUserRole } from "@/lib/user-role"

async function Volunteer({ id }: { id: string }) {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  const user = await requireRole(["admin", "manager"])

  const [role, result] = await Promise.all([getUserRole(user), getVolunteerDetails(id)])
  if (!result.ok) {
    // requireRole already handled signed-out and non-staff callers.
    if (result.error.type !== "backend") notFound()
    console.error("Failed to load volunteer", result.error)
    return (
      <ErrorState title="Couldn't load this volunteer" description="Refresh the page to try again." />
    )
  }

  // Only admins rename other people (FOR-65); anyone can rename themselves.
  const canRename = role === "admin" || result.data.volunteer.user_id === user.id

  return <VolunteerProfile details={result.data} canRename={canRename} />
}

export default function VolunteerProfilePage({ params }: PageProps<"/admin/volunteers/[id]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading volunteer" />}>
      {params.then(({ id }) => (
        <Volunteer id={id} />
      ))}
    </Suspense>
  )
}
