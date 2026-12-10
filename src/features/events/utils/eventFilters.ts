// The volunteer event list's filters, as they live in the URL. Pure, so the
// page (server) and the filter bar (client) share one definition.
import type { OpportunityFilters } from "../api/events"
import { isCalendarMonth } from "./calendar"
import { dayRangeToBounds, isCalendarDay } from "./formatEvent"

export interface EventFilterValues {
  /** Name search. */
  q: string
  category: string
  location: string
  /** YYYY-MM-DD, inclusive, in EVENT_TIME_ZONE. */
  from: string
  /** YYYY-MM-DD, inclusive, in EVENT_TIME_ZONE. */
  to: string
}

const KEYS = ["q", "category", "location", "from", "to"] as const satisfies readonly (keyof EventFilterValues)[]

export const EMPTY_EVENT_FILTERS: EventFilterValues = { q: "", category: "", location: "", from: "", to: "" }

type SearchParams = Record<string, string | string[] | undefined>

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? ""
}

/** Reads the filters from a page's searchParams, dropping malformed dates. */
export function parseEventFilters(params: SearchParams): EventFilterValues {
  const values = { ...EMPTY_EVENT_FILTERS }
  for (const key of KEYS) values[key] = first(params[key]).slice(0, 200)
  if (values.from && !isCalendarDay(values.from)) values.from = ""
  if (values.to && !isCalendarDay(values.to)) values.to = ""
  return values
}

export function hasEventFilters(values: EventFilterValues): boolean {
  return KEYS.some((key) => values[key] !== "")
}

export function toOpportunityFilters(values: EventFilterValues): OpportunityFilters {
  return {
    name: values.q || undefined,
    category: values.category || undefined,
    location: values.location || undefined,
    ...dayRangeToBounds(values.from, values.to),
  }
}

/**
 * The list URL for `values`, leaving out empty filters. `keep` carries other
 * page state (tab, view, month) that a filter change must not drop.
 */
export function eventFiltersHref(
  pathname: string,
  values: EventFilterValues,
  keep: Record<string, string> = {}
): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(keep)) if (value) params.set(key, value)
  for (const key of KEYS) if (values[key]) params.set(key, values[key])
  const query = params.toString()
  return query ? `${pathname}?${query}` : pathname
}

/** Figma "Find Events" tabs: "Discover Events" and "Your Registered Events". */
export type EventsTab = "discover" | "registered"
/** Figma "Grid view" / "Calendar view". */
export type EventsView = "grid" | "calendar"

export interface EventsPageState {
  tab: EventsTab
  view: EventsView
  /** "YYYY-MM" shown in the calendar, or "" for the current month. */
  month: string
}

export const DEFAULT_EVENTS_PAGE: EventsPageState = { tab: "discover", view: "grid", month: "" }

/** Reads the tab, view and calendar month, falling back to the defaults for anything unknown. */
export function parseEventsPageState(params: SearchParams): EventsPageState {
  const tab = first(params.tab)
  const view = first(params.view)
  const month = first(params.month)
  return {
    tab: tab === "registered" ? "registered" : "discover",
    view: view === "calendar" ? "calendar" : "grid",
    month: isCalendarMonth(month) ? month : "",
  }
}

/** The page state as URL params, leaving out defaults (the month only matters in the calendar). */
export function eventsPageParams(state: EventsPageState): Record<string, string> {
  const params: Record<string, string> = {}
  if (state.tab !== "discover") params.tab = state.tab
  if (state.view !== "grid") params.view = state.view
  if (state.view === "calendar" && state.month) params.month = state.month
  return params
}

/** /events with this page state and these filters. */
export function eventsPageHref(state: EventsPageState, values: EventFilterValues = EMPTY_EVENT_FILTERS): string {
  return eventFiltersHref("/events", values, eventsPageParams(state))
}
