"use client"

import { useId, useState } from "react"
import { MapPinIcon, SearchIcon, XIcon } from "lucide-react"

import { SearchField } from "@/components/common/forms"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

import { useRecentLocations } from "../hooks/useRecentLocations"
import { locationSuggestions } from "../utils/locationSuggestions"

interface LocationFilterProps {
  /** The location filter in the URL, or "" for any location. */
  value: string
  /** Distinct locations of the events coming up. */
  eventLocations: string[]
  /** The location on the volunteer's profile, offered first. */
  profileLocation?: string | null
  /** Keeps "Recently used" per account in this browser; without it the list holds only the profile location. */
  userId?: string | null
  onChoose: (location: string) => void
}

// The chosen place is tinted like the Date filter's chosen preset.
const ROW =
  "h-auto min-h-9 w-full justify-start px-2 py-1.5 text-left text-body-md font-normal whitespace-normal aria-pressed:bg-selected aria-pressed:text-brand"

/**
 * Figma "Filter by location" (862:25665): a search box, "Recently used" (the
 * volunteer's own location first, as the designer's note asks, then their
 * latest picks), and the places that have events coming up. Events store a
 * free-text address, so a typed place matches events whose address contains it.
 * Figma's "Use current location" is left out: events have no coordinates to
 * compare a position with.
 */
export function LocationFilter({ value, eventLocations, profileLocation, userId, onChoose }: LocationFilterProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [recent, remember] = useRecentLocations(userId)
  const recentId = useId()
  const placesId = useId()

  const typed = query.trim()
  const { recent: recentRows, places } = locationSuggestions({ profileLocation, recent, eventLocations, query: typed })
  const listed = [...recentRows, ...places]
  const offerTyped = typed !== "" && !listed.some((row) => row.toLocaleLowerCase() === typed.toLocaleLowerCase())

  function choose(location: string) {
    if (location) remember(location)
    onChoose(location)
    setQuery("")
    setOpen(false)
  }

  // Up and down move between the search box and the rows, as in a menu.
  function moveFocus(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement>("input, [data-location-option]")]
    const index = stops.findIndex((stop) => stop === document.activeElement)
    if (index === -1) return
    event.preventDefault()
    const next = event.key === "ArrowDown" ? Math.min(index + 1, stops.length - 1) : Math.max(index - 1, 0)
    stops[next].focus()
  }

  const row = (location: string) => (
    <li key={location}>
      <Button
        variant="ghost"
        className={ROW}
        aria-pressed={value === location}
        data-location-option=""
        onClick={() => choose(location)}
      >
        {location}
      </Button>
    </li>
  )

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger render={<Button variant={value ? "default" : "outline"} size="lg" />}>
        <MapPinIcon aria-hidden data-icon="inline-start" />
        {value || "Location"}
      </PopoverTrigger>
      <PopoverContent align="start" className="max-w-[calc(100vw-2rem)] gap-1 p-1.5" onKeyDown={moveFocus}>
        <PopoverTitle className="sr-only">Filter by location</PopoverTitle>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (typed) choose(typed)
          }}
        >
          <SearchField
            type="text"
            size="lg"
            clearLabel="Clear location search"
            aria-label="Search locations"
            placeholder="Search"
            value={query}
            onValueChange={setQuery}
          />
        </form>

        <div className="flex max-h-80 flex-col overflow-y-auto">
          {offerTyped && (
            <Button variant="ghost" className={ROW} data-location-option="" onClick={() => choose(typed)}>
              <SearchIcon aria-hidden data-icon="inline-start" />
              <span className="min-w-0 wrap-anywhere">Search for “{typed}”</span>
            </Button>
          )}
          {recentRows.length > 0 && (
            <>
              <p id={recentId} className="px-2 pt-2 pb-1 text-header-sm">
                Recently used
              </p>
              <ul aria-labelledby={recentId}>{recentRows.map(row)}</ul>
            </>
          )}
          {places.length > 0 && (
            <>
              <p id={placesId} className="px-2 pt-2 pb-1 text-header-sm">
                Places with events
              </p>
              <ul aria-labelledby={placesId}>{places.map(row)}</ul>
            </>
          )}
          {!typed && listed.length === 0 && (
            <p className="px-2 py-1.5 text-body-sm text-muted-foreground">
              No locations yet. Type a place and press Enter.
            </p>
          )}
        </div>

        {value && (
          <>
            <Separator className="my-0.5" />
            <Button variant="ghost" className={cn(ROW, "text-brand")} data-location-option="" onClick={() => choose("")}>
              <XIcon aria-hidden data-icon="inline-start" />
              Any location
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}
