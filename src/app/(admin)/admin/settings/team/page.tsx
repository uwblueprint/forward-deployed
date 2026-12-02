import { Suspense } from "react"

import { TeamSettings } from "./TeamSettings"

export default function TeamSettingsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading team…</p>}>
      <TeamSettings />
    </Suspense>
  )
}
