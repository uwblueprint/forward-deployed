"use client"

import { LayoutGridIcon, ListIcon, SearchIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { PageHeader } from "@/components/common/data-display"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { Event } from "@/lib/adapters/types"
import { cn } from "@/lib/utils"

import { groupEventsByMonth, matchesEventSearch, splitEventsByTime } from "../utils/groupEvents"
import { StaffEventCard } from "./StaffEventCard"
import { StaffEventList } from "./StaffEventList"

type View = "tile" | "list"

const VIEWS = [
  { value: "tile", label: "Tile", icon: LayoutGridIcon },
  { value: "list", label: "List", icon: ListIcon },
] as const

function ViewToggle({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div role="group" aria-label="View" className="inline-flex items-center rounded-lg bg-muted p-1">
      {VIEWS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(value)}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-body-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
            view === value && "bg-background text-foreground shadow-sm"
          )}
        >
          <Icon aria-hidden className="size-4" />
          {label}
        </button>
      ))}
    </div>
  )
}

function EventTiles({ events, now }: { events: Event[]; now: number }) {
  return (
    <div className="flex flex-col gap-6">
      {groupEventsByMonth(events, now).map((month) => (
        <section key={month.key} aria-label={month.label} className="flex flex-col gap-3">
          <h2 className="text-body-sm text-muted-foreground">{month.label}</h2>
          <div className="grid gap-3 xl:grid-cols-2">
            {month.events.map((event) => (
              <StaffEventCard key={event.id} event={event} now={now} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

export type StaffEventBrowserProps = {
  events: Event[]
  /** The time the page was rendered, so the server and the browser agree on which events are past. */
  now: number
}

/**
 * The staff Events page (Figma "Event Management" events list): upcoming and
 * past events, searchable, as tiles grouped by month or as a table.
 */
export function StaffEventBrowser({ events, now }: StaffEventBrowserProps) {
  const [view, setView] = useState<View>("tile")
  const [query, setQuery] = useState("")

  const tabs = useMemo(() => {
    const { upcoming, past } = splitEventsByTime(
      events.filter((event) => matchesEventSearch(event, query)),
      now
    )
    return [
      { value: "upcoming", label: "Upcoming Events", events: upcoming, empty: "No upcoming events." },
      { value: "past", label: "Past Events", events: past, empty: "No past events." },
    ]
  }, [events, query, now])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Events" actions={<ViewToggle view={view} onChange={setView} />} />

      <Tabs defaultValue="upcoming" className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList variant="line">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className="px-2 after:bg-primary">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <InputGroup className="w-full sm:max-w-xs">
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Search Events"
              placeholder="Search Events"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </InputGroup>
        </div>

        {tabs.map((tab) => (
          <TabsContent key={tab.value} value={tab.value}>
            {tab.events.length === 0 ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-body-sm text-muted-foreground">
                {query.trim() ? `No events match “${query.trim()}”.` : tab.empty}
              </p>
            ) : view === "tile" ? (
              <EventTiles events={tab.events} now={now} />
            ) : (
              <StaffEventList events={tab.events} now={now} />
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
