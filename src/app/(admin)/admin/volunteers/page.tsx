import { Suspense } from "react"

import { PageHeader } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { requireRole } from "@/features/auth"
import { VolunteerList } from "@/features/volunteers"
import { volunteerRepo, type VolunteerWithUser } from "@/lib/adapters"

async function Volunteers() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  // RLS still scopes rows to the admin's organization.
  await requireRole(["admin", "manager"])

  let volunteers: VolunteerWithUser[]
  try {
    volunteers = await volunteerRepo.getAllWithUser()
  } catch (error) {
    console.error("Failed to load volunteers", error)
    return (
      <ErrorState title="Couldn't load volunteers" description="Refresh the page to try again." />
    )
  }

  return <VolunteerList volunteers={volunteers} />
}

export default function AdminVolunteersPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: "Volunteers" }, { label: "Directory" }]}
        title="Volunteer Directory"
        description="Everyone who has signed up, with their application status."
      />

      <Suspense fallback={<LoadingState label="Loading volunteers" />}>
        <Volunteers />
      </Suspense>
    </div>
  )
}
