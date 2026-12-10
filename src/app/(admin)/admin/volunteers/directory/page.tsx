import { Suspense } from "react"

import { PageHeader } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { VolunteerList } from "@/features/volunteers"

import { loadDirectory } from "../_lib/directory"

const HEADER = (
  <PageHeader
    breadcrumbs={[{ label: "Volunteers", href: "/admin/volunteers" }, { label: "Directory" }]}
    breadcrumbsPlacement="top-bar"
    title="Volunteer Directory"
  />
)

async function Directory() {
  const directory = await loadDirectory()
  if (!directory.ok) {
    return (
      <div className="flex flex-col gap-6">
        {HEADER}
        <ErrorState title="Couldn't load volunteers" description="Refresh the page to try again." />
      </div>
    )
  }

  return (
    <VolunteerList
      volunteers={directory.volunteers}
      answers={directory.answers}
      lastActive={directory.lastActive}
      canInvite={directory.canInvite}
      heading="page"
    />
  )
}

// Figma "Volunteer Directory": the directory on its own. The list draws its own header.
export default function VolunteerDirectoryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          {HEADER}
          <LoadingState label="Loading volunteers" />
        </div>
      }
    >
      <Directory />
    </Suspense>
  )
}
