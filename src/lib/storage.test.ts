import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/supabase/env", () => ({
  getSupabaseEnv: () => ({ url: "http://supabase.test/", anonKey: "anon" }),
}))

import { generatedFileName, publicFileUrl } from "./storage"

describe("publicFileUrl", () => {
  it("builds the public address of a stored file", () => {
    expect(publicFileUrl("event-covers", "org-1/cover.png")).toBe(
      "http://supabase.test/storage/v1/object/public/event-covers/org-1/cover.png"
    )
  })

  it("encodes each part of the path but keeps the folders", () => {
    expect(publicFileUrl("avatars", "v 1/my photo.png")).toBe(
      "http://supabase.test/storage/v1/object/public/avatars/v%201/my%20photo.png"
    )
  })

  it("passes a missing path through as null", () => {
    expect(publicFileUrl("event-covers", null)).toBeNull()
    expect(publicFileUrl("event-covers", "")).toBeNull()
  })
})

describe("generatedFileName", () => {
  it("keeps the extension, lower-cased, and nothing else of the original name", () => {
    const name = generatedFileName("My Summer Photo.PNG")
    expect(name).toMatch(/^[0-9a-f-]{36}\.png$/)
  })

  it("works for a name with no extension", () => {
    expect(generatedFileName("resume")).toMatch(/^[0-9a-f-]{36}$/)
  })
})
