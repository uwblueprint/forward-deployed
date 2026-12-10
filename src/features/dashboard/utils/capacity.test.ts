import { describe, expect, it } from "vitest"

import { capacityState } from "./capacity"

describe("capacityState", () => {
  it.each([
    [null, 50, "unlimited"],
    [10, 0, "open"],
    [10, 7, "open"],
    [10, 8, "near-full"],
    [10, 9, "near-full"],
    [10, 10, "full"],
    [10, 12, "full"],
    [10, null, "open"],
  ] as const)("capacity %s with %s signed up is %s", (capacity, registration_count, expected) => {
    expect(capacityState({ capacity, registration_count })).toBe(expected)
  })
})
