import { describe, expect, it } from "vitest"

import { eventIdParam } from "./eventIdParam"

const ID = "cf97c57a-6d47-4c72-a420-d84d0948c42d"

describe("eventIdParam", () => {
  it("passes a clean id through", () => {
    expect(eventIdParam(ID)).toBe(ID)
  })

  it("drops interception markers the dev server leaves on the front", () => {
    expect(eventIdParam(`(.)${ID}`)).toBe(ID)
    expect(eventIdParam(`(.)(.)(.)(.)(.)${ID}`)).toBe(ID)
    expect(eventIdParam(`(..)(..)${ID}`)).toBe(ID)
    expect(eventIdParam(`(...)${ID}`)).toBe(ID)
  })

  it("leaves anything else alone, so a bad id is still not found", () => {
    expect(eventIdParam("not-a-uuid")).toBe("not-a-uuid")
    expect(eventIdParam(`x(.)${ID}`)).toBe(`x(.)${ID}`)
  })
})
