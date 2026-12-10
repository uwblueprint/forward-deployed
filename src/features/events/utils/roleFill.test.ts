import { describe, expect, it } from "vitest"

import { isRoleFull, roleFill } from "./roleFill"

describe("roleFill", () => {
  it("says how full a role is, or how many took one with no limit", () => {
    expect(roleFill({ spots: 5, filled: 3 })).toBe("3/5 filled")
    expect(roleFill({ spots: null, filled: 3 })).toBe("3 signed up")
  })

  it("is full only with a limit that's reached", () => {
    expect(isRoleFull({ spots: 3, filled: 3 })).toBe(true)
    expect(isRoleFull({ spots: 3, filled: 2 })).toBe(false)
    expect(isRoleFull({ spots: null, filled: 99 })).toBe(false)
  })
})
