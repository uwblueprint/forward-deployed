import { describe, expect, it } from "vitest"

import {
  MAX_RECENT_LOCATIONS,
  addRecentLocation,
  locationSuggestions,
  parseRecentLocations,
  recentLocationsKey,
} from "./locationSuggestions"

describe("recent locations", () => {
  it("keys the list by account", () => {
    expect(recentLocationsKey("user-1")).not.toBe(recentLocationsKey("user-2"))
  })

  it("puts the latest pick first, once, whatever its case, and keeps only the newest few", () => {
    let recent: string[] = []
    for (const place of ["Waterloo, ON", "Markham, ON", "waterloo, on"]) recent = addRecentLocation(recent, place)
    expect(recent).toEqual(["waterloo, on", "Markham, ON"])

    for (let i = 0; i < MAX_RECENT_LOCATIONS + 2; i += 1) recent = addRecentLocation(recent, `Place ${i}`)
    expect(recent).toHaveLength(MAX_RECENT_LOCATIONS)
    expect(recent[0]).toBe(`Place ${MAX_RECENT_LOCATIONS + 1}`)
  })

  it("ignores blank picks", () => {
    expect(addRecentLocation(["Guelph"], "   ")).toEqual(["Guelph"])
  })

  it("reads only a stored list of strings", () => {
    expect(parseRecentLocations(JSON.stringify(["Guelph", 4, " ", "Kitchener"]))).toEqual(["Guelph", "Kitchener"])
    expect(parseRecentLocations("not json")).toEqual([])
    expect(parseRecentLocations(JSON.stringify({ a: 1 }))).toEqual([])
    expect(parseRecentLocations(null)).toEqual([])
  })
})

describe("locationSuggestions", () => {
  const eventLocations = ["Town Square, 456 Music Way", "Waterloo Park", "Markham, ON"]

  it("starts Recently used with the profile location, then the picks, and lists each place once", () => {
    expect(
      locationSuggestions({ profileLocation: "Waterloo, ON", recent: ["Markham, ON", "waterloo, on"], eventLocations })
    ).toEqual({
      recent: ["Waterloo, ON", "Markham, ON"],
      places: ["Town Square, 456 Music Way", "Waterloo Park"],
    })
  })

  it("works without a profile location or picks", () => {
    expect(locationSuggestions({ profileLocation: null, recent: [], eventLocations })).toEqual({
      recent: [],
      places: eventLocations,
    })
  })

  it("narrows both lists to what was typed", () => {
    expect(
      locationSuggestions({ profileLocation: "Waterloo, ON", recent: ["Guelph"], eventLocations, query: " WATERLOO " })
    ).toEqual({ recent: ["Waterloo, ON"], places: ["Waterloo Park"] })
  })
})
