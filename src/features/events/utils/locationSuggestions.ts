// The Find Events location filter's lists (Figma 862:25665). Pure, so the
// popover and its browser storage share one definition.

/** Rows under "Recently used": the volunteer's own location, then their latest picks. */
export const MAX_RECENT_LOCATIONS = 5

/** Recently used locations live in the volunteer's browser, one list per account. */
export function recentLocationsKey(userId: string): string {
  return `events:recent-locations:${userId}`
}

const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()

/** Trimmed, non-empty, first spelling of each kept (case-insensitive), at most `limit`. */
function distinctLocations(values: readonly (string | null | undefined)[], limit = Infinity): string[] {
  const out: string[] = []
  for (const value of values) {
    const text = typeof value === "string" ? value.trim() : ""
    if (!text || out.some((kept) => same(kept, text))) continue
    out.push(text)
    if (out.length >= limit) break
  }
  return out
}

/** Reads what was stored, ignoring anything that isn't a list of strings (old or hand-edited storage). */
export function parseRecentLocations(raw: string | null): string[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return distinctLocations(
      value.filter((item): item is string => typeof item === "string"),
      MAX_RECENT_LOCATIONS
    )
  } catch {
    return []
  }
}

/** `location` moved (or added) to the front, most recent first. */
export function addRecentLocation(recent: readonly string[], location: string): string[] {
  return distinctLocations([location, ...recent], MAX_RECENT_LOCATIONS)
}

export interface LocationSuggestions {
  /** "Recently used": the profile location first (designer note on 862:25665), then recent picks. */
  recent: string[]
  /** Places that have events coming up, apart from those already under "Recently used". */
  places: string[]
}

/**
 * The popover's two lists, narrowed to what the search box holds. Each place
 * shows once: a recent pick that also has events stays under "Recently used".
 */
export function locationSuggestions({
  profileLocation,
  recent,
  eventLocations,
  query = "",
}: {
  profileLocation: string | null | undefined
  recent: readonly string[]
  eventLocations: readonly string[]
  query?: string
}): LocationSuggestions {
  const recentRows = distinctLocations([profileLocation, ...recent], MAX_RECENT_LOCATIONS)
  const places = distinctLocations(eventLocations).filter((place) => !recentRows.some((row) => same(row, place)))
  const needle = query.trim().toLocaleLowerCase()
  const matches = (value: string) => value.toLocaleLowerCase().includes(needle)
  return { recent: recentRows.filter(matches), places: places.filter(matches) }
}
