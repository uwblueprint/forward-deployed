"use client"

import { useCallback, useSyncExternalStore } from "react"

import { addRecentLocation, parseRecentLocations, recentLocationsKey } from "../utils/locationSuggestions"

const NONE: string[] = []
const listeners = new Set<() => void>()
// The parsed list for the last stored text read, so every render gets the same array back.
let cached: { key: string; raw: string | null; value: string[] } | null = null

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab picking a location updates this one too.
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

function read(key: string | null): string[] {
  if (!key) return NONE
  let raw: string | null
  try {
    raw = window.localStorage.getItem(key)
  } catch {
    // Storage can be blocked; the filter still works, just without the list.
    return NONE
  }
  if (cached?.key !== key || cached.raw !== raw) cached = { key, raw, value: parseRecentLocations(raw) }
  return cached.value
}

/**
 * The locations this volunteer picked lately, kept in their browser per
 * account (there is no column for them), and a function that records a pick.
 */
export function useRecentLocations(userId: string | null | undefined) {
  const key = userId ? recentLocationsKey(userId) : null
  const recent = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => NONE
  )

  const remember = useCallback(
    (location: string) => {
      if (!key || !location.trim()) return
      try {
        window.localStorage.setItem(key, JSON.stringify(addRecentLocation(read(key), location)))
      } catch {
        return
      }
      for (const listener of listeners) listener()
    },
    [key]
  )

  return [recent, remember] as const
}
