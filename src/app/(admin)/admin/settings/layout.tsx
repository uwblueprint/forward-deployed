import { PageHeader } from "@/components/common/data-display"
import { Suspense } from "react"

import { requireRole } from "@/features/auth"
import { SettingsNav } from "@/features/settings"

// Every settings page is admin-only. Each page still calls requireRole itself,
// since a layout's check can't gate what its pages return.
async function RequireAdmin({ children }: { children: React.ReactNode }) {
  await requireRole("admin")

  return children
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <RequireAdmin>
        <div className="flex flex-col gap-6">
          <PageHeader title="Settings" description="How your organization is set up and what it asks volunteers." />
          <SettingsNav />
          {children}
        </div>
      </RequireAdmin>
    </Suspense>
  )
}
