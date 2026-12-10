"use client"

import { CalendarSearchIcon, LayoutGridIcon, ListIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { PageHeader } from "@/components/common/data-display"
import { SearchField } from "@/components/common/forms"
import { EmptyState } from "@/components/common/states"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { Event } from "@/lib/adapters/types"
import { cn } from "@/lib/utils"

import { groupEventsByMonth, matchesEventSearch, splitEventsByTime } from "../utils/groupEvents"
import { StaffEventCard } from "./StaffEventCard"
import { StaffEventList } from "./StaffEventList"

type View = "tile" | "list"

/** The two tabs, as `?view=` names them so other pages can link straight to one. */
export type StaffEventTab = "upcoming" | "past"

const VIEWS = [
  { value: "tile", label: "Tile", icon: LayoutGridIcon },
  { value: "list", label: "List", icon: ListIcon },
] as const

// Figma "tabs" Type=Filled with icon items: a 48px bg/tertiary track (radius 6, padding 4)
// around 40px items (radius 3). Toggle buttons rather than tabs: both views show the same
// list, so there is no separate panel for each.
function ViewToggle({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div role="group" aria-label="View" className="inline-flex h-12 items-center rounded-sm bg-tertiary p-1">
      {VIEWS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(value)}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-[3px] px-3 py-2 text-button text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
            view === value && "bg-background text-foreground"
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
        <section key={month.key} aria-label={month.label} className="flex flex-col gap-2.5">
          <h2 className="text-body-sm text-muted-foreground">{month.label}</h2>
          <div className="grid gap-4 xl:grid-cols-2">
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
  /** The tab to open on, from `?view=`. Defaults to upcoming. */
  initialTab?: StaffEventTab
}

/**
 * The staff Events page (Figma "Event Management" events list): upcoming and
 * past events, searchable, as tiles grouped by month or as a table. The open
 * tab is kept in `?view=`, so a refresh or a shared link lands on the same one.
 */
export function StaffEventBrowser({ events, now, initialTab = "upcoming" }: StaffEventBrowserProps) {
  const [view, setView] = useState<View>("tile")
  const [tab, setTab] = useState<StaffEventTab>(initialTab)
  const [query, setQuery] = useState("")

  const tabs = useMemo(() => {
    const { upcoming, past } = splitEventsByTime(
      events.filter((event) => matchesEventSearch(event, query)),
      now
    )
    return [
      { value: "upcoming", label: "Upcoming Events", events: upcoming, empty: "No upcoming events" },
      { value: "past", label: "Past Events", events: past, empty: "No past events" },
    ] as const
  }, [events, query, now])

  function changeTab(next: StaffEventTab) {
    setTab(next)
    // Next keeps its router in step with history.replaceState, so this doesn't refetch the page.
    const url = new URL(window.location.href)
    url.searchParams.set("view", next)
    window.history.replaceState(null, "", url)
  }

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Events" actions={<ViewToggle view={view} onChange={setView} />} />

      <Tabs value={tab} onValueChange={(value) => changeTab(value as StaffEventTab)} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList variant="line">
            {tabs.map((item) => (
              <TabsTrigger key={item.value} value={item.value}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <SearchField
            size="lg"
            className="w-full sm:w-89"
            aria-label="Search Events"
            placeholder="Search Events"
            value={query}
            onValueChange={setQuery}
          />
        </div>

        {tabs.map((item) => (
          <TabsContent key={item.value} value={item.value}>
            {item.events.length === 0 ? (
              query.trim() ? (
                <EmptyState
                  icon={CalendarSearchIcon}
                  title={`No events match “${query.trim()}”`}
                  description="Try another title, place or category."
                />
              ) : (
                <EmptyState title={item.empty} />
              )
            ) : view === "tile" ? (
              <EventTiles events={item.events} now={now} />
            ) : (
              <StaffEventList events={item.events} now={now} />
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
