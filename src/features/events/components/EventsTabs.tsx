"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { CountBadge } from "@/components/common/data-display"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import type { EventsTab } from "../utils/eventFilters"

interface EventsTabsProps {
  tab: EventsTab
  /** Events in the Discover tab, for its count badge. */
  discoverCount: number
  /** The page URL with each tab selected, so the tab survives a refresh or a shared link. */
  hrefs: Record<EventsTab, string>
  discover: React.ReactNode
  registered: React.ReactNode
}

/**
 * Figma "Find Events" tabs: "Discover Events" with a count and "Your Registered
 * Events". Both panels arrive from the server, so switching is instant; the URL
 * follows so the server renders the same tab next time.
 */
export function EventsTabs({ tab, discoverCount, hrefs, discover, registered }: EventsTabsProps) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [value, setValue] = useState<EventsTab>(tab)
  // Follow the URL when it changes from elsewhere (back/forward, a link).
  const [syncedTab, setSyncedTab] = useState(tab)
  if (tab !== syncedTab) {
    setSyncedTab(tab)
    setValue(tab)
  }

  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        const selected = next === "registered" ? "registered" : "discover"
        setValue(selected)
        startTransition(() => router.replace(hrefs[selected], { scroll: false }))
      }}
      className="gap-4"
    >
      <TabsList variant="line" className="h-auto w-full justify-start border-b border-border p-0">
        <TabsTrigger value="discover" className="flex-none">
          Discover Events
          <CountBadge count={discoverCount} selected={value === "discover"} />
        </TabsTrigger>
        <TabsTrigger value="registered" className="flex-none">
          Your Registered Events
        </TabsTrigger>
      </TabsList>
      <TabsContent value="discover" className="flex flex-col gap-4">
        {discover}
      </TabsContent>
      <TabsContent value="registered" className="flex flex-col gap-4">
        {registered}
      </TabsContent>
    </Tabs>
  )
}
