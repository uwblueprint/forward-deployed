import { Suspense } from "react"

import { TeamSettings } from "./TeamSettings"

export default function TeamSettingsPage() {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted-foreground">Loading team…</p>}>
      <TeamSettings />
    </Suspense>
  )
}
