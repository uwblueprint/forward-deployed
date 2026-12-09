import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const mockGetUser = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table) })),
}))

import { getMyProfile } from "./myProfile"

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1", email: "auth@example.com" } } })
})

describe("getMyProfile", () => {
  it("is unauthenticated without a session, and reads nothing", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    expect(await getMyProfile()).toEqual({ ok: false, error: { type: "unauthenticated" } })
    expect(db.queries).toHaveLength(0)
  })

  it("returns the person's own name, email and volunteer details", async () => {
    db.respond("users.select", { data: { first_name: "Ada", last_name: "Lovelace", email: "ada@example.com" }, error: null })
    db.respond("volunteers.select", {
      data: { phone: "519-555-0101", location: "Waterloo", availability: [{ weekday: "monday", shift: "morning" }] },
      error: null,
    })

    expect(await getMyProfile()).toEqual({
      ok: true,
      data: {
        userId: "user-1",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.com",
        details: { phone: "519-555-0101", location: "Waterloo", availability: [{ weekday: "monday", shift: "morning" }] },
      },
    })
    expect(argsOf(db.find("users.select")[0], "eq")).toEqual(["id", "user-1"])
    expect(argsOf(db.find("volunteers.select")[0], "eq")).toEqual(["user_id", "user-1"])
  })

  it("has no details before onboarding, and falls back to the sign-in email", async () => {
    db.respond("users.select", { data: null, error: null })
    db.respond("volunteers.select", { data: null, error: null })

    expect(await getMyProfile()).toEqual({
      ok: true,
      data: { userId: "user-1", firstName: "", lastName: "", email: "auth@example.com", details: null },
    })
  })

  it("hides the database's own message when a read fails", async () => {
    db.respond("users.select", { data: null, error: { code: "XX000", message: "relation secret does not exist" } })
    db.respond("volunteers.select", { data: null, error: null })

    expect(await getMyProfile()).toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})
