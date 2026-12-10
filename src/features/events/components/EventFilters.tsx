"use client"

import { useEffect, useId, useRef, useState, useTransition } from "react"
import { usePathname, useRouter } from "next/navigation"
import { CalendarIcon, ChevronDownIcon, MapPinIcon, XIcon } from "lucide-react"

import { SearchField } from "@/components/common/forms"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

import { formatDayRange, monthAround, weekAround } from "../utils/calendar"
import type { EventFilterValues } from "../utils/eventFilters"
import { EMPTY_EVENT_FILTERS, eventFiltersHref, hasEventFilters } from "../utils/eventFilters"
import { RangeCalendar } from "./RangeCalendar"

const SEARCH_DEBOUNCE_MS = 300
const ALL_CATEGORIES = "__all__"

interface EventFiltersProps {
  values: EventFilterValues
  categories: string[]
  locations: string[]
  /** "YYYY-MM-DD" on the organization's calendar, for "This week" and "This month". */
  today: string
  /** Page state every filter URL keeps (tab, view, month). */
  keep?: Record<string, string>
  /** Figma's calendar view has no Date button: the month is the date filter. */
  showDate?: boolean
}

/**
 * Figma "Find Events" toolbar: name search, location, date, plus a category
 * select (FOR-109). Every filter lives in the URL, so the server page re-queries
 * getOpportunities and links stay shareable.
 */
export function EventFilters({ values, categories, locations, today, keep = {}, showDate = true }: EventFiltersProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()

  // The search box is local while typing; it follows the URL only when that
  // changes from elsewhere (back/forward, Clear filters) - not when one of our
  // own debounced searches lands, which would clobber anything typed since.
  // Every outstanding search is tracked, so a slow "a" landing after "ab" was
  // sent is still recognised as ours.
  const [query, setQuery] = useState(values.q)
  const [syncedQuery, setSyncedQuery] = useState(values.q)
  const [pushedQueries, setPushedQueries] = useState<string[]>([values.q])
  if (values.q !== syncedQuery) {
    setSyncedQuery(values.q)
    const index = pushedQueries.lastIndexOf(values.q)
    if (index === -1) {
      setQuery(values.q)
      setPushedQueries([values.q])
    } else {
      // Responses older than this one can no longer arrive in a way that matters.
      setPushedQueries(pushedQueries.slice(index))
    }
  }

  const [locationQuery, setLocationQuery] = useState("")
  const [locationOpen, setLocationOpen] = useState(false)

  // Filter changes made before the server's new props arrive. Each change
  // builds on the last one (not on stale props), so From-then-To keeps both.
  // Cleared once the props catch up to our latest URL, or move to a URL we
  // never pushed (back/forward).
  const [pendingNav, setPendingNav] = useState<{ values: EventFilterValues; hrefs: string[] } | null>(null)
  const [syncedValues, setSyncedValues] = useState(values)
  if (values !== syncedValues) {
    setSyncedValues(values)
    if (pendingNav) {
      const href = eventFiltersHref(pathname, values, keep)
      const { hrefs } = pendingNav
      if (href === hrefs[hrefs.length - 1] || !hrefs.includes(href)) setPendingNav(null)
    }
  }
  const current = pendingNav?.values ?? values

  // For the debounce timer and back-to-back events, which can run before a re-render.
  const currentRef = useRef(current)
  const keepRef = useRef(keep)
  useEffect(() => {
    currentRef.current = current
    keepRef.current = keep
  })

  function apply(changes: Partial<EventFilterValues>) {
    const next = { ...currentRef.current, ...changes }
    const href = eventFiltersHref(pathname, next, keepRef.current)
    currentRef.current = next
    setPendingNav((prev) => ({ values: next, hrefs: [...(prev?.hrefs ?? []), href] }))
    startTransition(() => {
      router.replace(href, { scroll: false })
    })
  }

  useEffect(() => {
    if (query.trim() === currentRef.current.q) return
    const timer = setTimeout(() => {
      setPushedQueries((prev) => [...prev, query.trim()])
      apply({ q: query.trim() })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
    // apply reads the latest values through currentRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  const locationMatches = locations.filter((location) =>
    location.toLowerCase().includes(locationQuery.trim().toLowerCase())
  )

  function clearAll() {
    setQuery("")
    setPushedQueries((prev) => [...prev, ""])
    apply(EMPTY_EVENT_FILTERS)
  }

  function chooseLocation(location: string) {
    apply({ location })
    setLocationQuery("")
    setLocationOpen(false)
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center" aria-busy={pending}>
      <SearchField
        size="lg"
        className="sm:w-64"
        aria-label="Search events by name"
        placeholder="Search for an event"
        value={query}
        onValueChange={setQuery}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Popover open={locationOpen} onOpenChange={setLocationOpen}>
          <PopoverTrigger render={<Button variant={current.location ? "default" : "outline"} size="lg" />}>
            <MapPinIcon aria-hidden data-icon="inline-start" />
            {current.location || "Location"}
          </PopoverTrigger>
          <PopoverContent align="start" className="gap-1 p-1.5">
            <PopoverTitle className="sr-only">Filter by location</PopoverTitle>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (locationQuery.trim()) chooseLocation(locationQuery.trim())
              }}
            >
              <SearchField
                type="text"
                clearLabel="Clear location search"
                aria-label="Search locations"
                placeholder="Search"
                value={locationQuery}
                onValueChange={setLocationQuery}
              />
            </form>
            <ul className="flex max-h-60 flex-col overflow-y-auto">
              {locationMatches.map((location) => (
                <li key={location}>
                  <Button
                    variant="ghost"
                    className="h-8 w-full justify-start font-normal"
                    aria-pressed={current.location === location}
                    onClick={() => chooseLocation(location)}
                  >
                    {location}
                  </Button>
                </li>
              ))}
              {locationMatches.length === 0 && (
                <li className="px-2.5 py-1.5 text-caption-md text-muted-foreground">
                  {locationQuery.trim() ? "Press Enter to search this location" : "No locations yet"}
                </li>
              )}
            </ul>
            {current.location && (
              <Button variant="ghost" className="justify-start text-brand" onClick={() => chooseLocation("")}>
                <XIcon aria-hidden data-icon="inline-start" />
                Any location
              </Button>
            )}
          </PopoverContent>
        </Popover>

        {showDate && (
          <DateFilter from={current.from} to={current.to} today={today} onApply={(range) => apply(range)} />
        )}

        <Select
          value={current.category || ALL_CATEGORIES}
          onValueChange={(value) => apply({ category: !value || value === ALL_CATEGORIES ? "" : String(value) })}
        >
          <SelectTrigger size="lg" aria-label="Category">
            <SelectValue>
              {(value: string | null) => (!value || value === ALL_CATEGORIES ? "All categories" : value)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category} value={category}>
                {category}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasEventFilters(current) && (
          <Button variant="link" onClick={clearAll}>
            Clear filters
          </Button>
        )}
      </div>
    </div>
  )
}

/**
 * Figma "Filter by date": "This week" (with its days), "This month", and
 * "Specific date range", which opens a month to pick the first and last day.
 * Once applied the button fills and reads "Nov 17 → Nov 22".
 */
function DateFilter({
  from,
  to,
  today,
  onApply,
}: {
  from: string
  to: string
  today: string
  onApply: (range: { from: string; to: string }) => void
}) {
  const [open, setOpen] = useState(false)
  const [rangeOpen, setRangeOpen] = useState(false)
  const rangeId = useId()

  const week = weekAround(today)
  const month = monthAround(today)
  const isWeek = from === week.from && to === week.to
  const isMonth = from === month.from && to === month.to
  const isCustom = Boolean(from || to) && !isWeek && !isMonth
  const label = formatDayRange(from, to)

  function choose(range: { from: string; to: string }) {
    onApply(range)
    setOpen(false)
  }

  const row = (selected: boolean) =>
    cn(
      "h-10 w-full justify-between px-3 text-body-md font-normal",
      selected && "bg-selected text-brand hover:bg-selected aria-expanded:bg-selected"
    )

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        // Reopening with a picked range shows it in the month.
        if (next) setRangeOpen(isCustom)
      }}
    >
      <PopoverTrigger render={<Button variant={from || to ? "default" : "outline"} size="lg" />}>
        <CalendarIcon aria-hidden data-icon="inline-start" />
        {label || "Date"}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 gap-1 p-1.5">
        <PopoverTitle className="sr-only">Filter by date</PopoverTitle>
        <Button variant="ghost" aria-pressed={isWeek} className={row(isWeek)} onClick={() => choose(week)}>
          This week{" "}
          <span className="text-caption-md text-muted-foreground">
            {formatDayRange(week.from, week.to).replace(" → ", " - ")}
          </span>
        </Button>
        <Button variant="ghost" aria-pressed={isMonth} className={row(isMonth)} onClick={() => choose(month)}>
          This month
        </Button>
        <Button
          variant="ghost"
          aria-expanded={rangeOpen}
          aria-controls={rangeId}
          className={row(isCustom || rangeOpen)}
          onClick={() => setRangeOpen((value) => !value)}
        >
          {isCustom ? label : "Specific date range"}
          <ChevronDownIcon aria-hidden className={cn("transition-transform", rangeOpen && "rotate-180")} />
        </Button>
        {rangeOpen && (
          <div id={rangeId} className="border-t border-border px-1 pt-2">
            <RangeCalendar from={from} to={to} today={today} onSelect={choose} />
          </div>
        )}
        {(from || to) && (
          <Button variant="link" className="self-start" onClick={() => choose({ from: "", to: "" })}>
            Clear dates
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}
