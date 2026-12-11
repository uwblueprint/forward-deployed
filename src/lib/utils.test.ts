import { describe, expect, it } from "vitest"

import { cn, moveItem } from "@/lib/utils"

describe("cn", () => {
  it("joins class names and skips falsy values", () => {
    expect(cn("a", false, null, undefined, "c")).toBe("a c")
  })

  it("lets later Tailwind classes override conflicting earlier ones", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4")
  })

  it("keeps a type token next to a text colour", () => {
    expect(cn("text-body-sm", "text-destructive")).toBe("text-body-sm text-destructive")
    expect(cn("h-6 text-caption-sm", "bg-info-muted text-info")).toBe("h-6 text-caption-sm bg-info-muted text-info")
  })

  it("lets a later type token replace an earlier size", () => {
    expect(cn("text-sm", "text-body-md")).toBe("text-body-md")
    expect(cn("text-header-lg", "text-header-sm")).toBe("text-header-sm")
  })
})

describe("moveItem", () => {
  it("moves one item up or down and leaves the list it was given alone", () => {
    const items = ["a", "b", "c"]
    expect(moveItem(items, 2, -1)).toEqual(["a", "c", "b"])
    expect(moveItem(items, 0, 1)).toEqual(["b", "a", "c"])
    expect(items).toEqual(["a", "b", "c"])
  })
})
