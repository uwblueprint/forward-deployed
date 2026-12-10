import { Suspense, type ReactNode } from "react"

import { Breadcrumbs } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Skeleton } from "@/components/ui/skeleton"
import { requireRole } from "@/features/auth"
import { ApplicationsOverview, listApplications } from "@/features/crm"
import { VolunteerList } from "@/features/volunteers"

import { loadDirectory } from "./_lib/directory"

async function Applications() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  const result = await listApplications()
  if (!result.ok) {
    console.error("Failed to load applications", result.error)
    return <ErrorState title="Couldn't load applications" description="Refresh the page to try again." />
  }
  // After the request-bound reads above, so the time belongs to this request.
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()
  return <ApplicationsOverview applications={result.data} now={now} />
}

async function Directory() {
  const directory = await loadDirectory()
  if (!directory.ok) {
    return <ErrorState title="Couldn't load volunteers" description="Refresh the page to try again." />
  }
  return (
    <VolunteerList
      volunteers={directory.volunteers}
      answers={directory.answers}
      lastActive={directory.lastActive}
      canInvite={directory.canInvite}
      heading="section"
    />
  )
}

/** Figma's faint blue band behind the directory, edge to edge of the page. */
function DirectoryBand({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 bg-linear-to-b from-brand/6 to-transparent to-20% px-4 pt-10 md:-mx-6 md:px-6">
      {children}
    </div>
  )
}

/**
 * Figma "Volunteer CRM home": the Applications cards, then the Volunteer
 * Directory. The directory alone is at /admin/volunteers/directory.
 */
export default function VolunteersHomePage() {
  return (
    <div className="flex flex-col gap-8">
      <Breadcrumbs items={[{ label: "Volunteers" }]} placement="top-bar" />
      {/* Figma has no visible title here; the top bar names the page. */}
      <h1 className="sr-only">Volunteers</h1>

      {/* One boundary for both, so they hydrate together. A ?volunteer= link opens the modal
          flyout as soon as the directory hydrates, and the flyout marks the rest of the page
          aria-hidden; a separate Applications boundary still waiting to hydrate would then
          meet that attribute and fail hydration. */}
      <Suspense
        fallback={
          <>
            <div role="status" className="flex gap-4">
              <span className="sr-only">Loading applications</span>
              <Skeleton aria-hidden className="h-24 w-60 rounded-xl bg-tertiary" />
            </div>
            <DirectoryBand>
              <LoadingState label="Loading volunteers" />
            </DirectoryBand>
          </>
        }
      >
        <Applications />
        <DirectoryBand>
          <Directory />
        </DirectoryBand>
      </Suspense>
    </div>
  )
}
