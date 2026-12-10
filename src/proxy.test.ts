// @vitest-environment node
import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockFrom, mockMaybeSingle, cookieWrites } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockMaybeSingle: vi.fn(),
  cookieWrites: { value: [] as { name: string; value: string; options: object }[] },
}))

vi.mock("@/lib/supabase/env", () => ({ getSupabaseEnv: () => ({ url: "http://127.0.0.1:54321", anonKey: "anon" }) }))

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(
    (_url: string, _key: string, options: { cookies: { setAll: (cookies: typeof cookieWrites.value) => void } }) => ({
      auth: {
        getUser: async () => {
          // A refreshed session writes its cookies while the user is read.
          if (cookieWrites.value.length) options.cookies.setAll(cookieWrites.value)
          return mockGetUser()
        },
      },
      from: mockFrom.mockImplementation(() => ({
        select: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }),
      })),
    })
  ),
}))

import { proxy } from "./proxy"

const request = (path: string) => new NextRequest(new URL(path, "http://localhost:3100"))
const rewrittenTo = (response: Response) => response.headers.get("x-middleware-rewrite")
const signedInAs = (role: string | null) => {
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockMaybeSingle.mockResolvedValue({ data: role ? { role } : null, error: null })
}

beforeEach(() => {
  vi.clearAllMocks()
  cookieWrites.value = []
})

describe("proxy", () => {
  it("still sends a signed-out visitor from a staff page to sign in", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    const response = await proxy(request("/admin/events"))

    expect(response.headers.get("location")).toBe("http://localhost:3100/login")
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it.each([
    ["a volunteer", "volunteer", "/admin/dashboard"],
    ["a volunteer", "volunteer", "/admin/settings"],
    ["someone without a membership", null, "/admin/volunteers/123"],
    ["a manager", "manager", "/admin/settings"],
    ["a manager", "manager", "/admin/settings/team"],
  ])("answers %s on %s with the not-found page, before anything renders", async (_who, role, path) => {
    signedInAs(role)

    const response = await proxy(request(path))

    expect(rewrittenTo(response)).toBe("http://localhost:3100/_not-found")
    expect(mockFrom).toHaveBeenCalledWith("memberships")
  })

  it("treats a failed membership lookup as not staff", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
    mockMaybeSingle.mockResolvedValue({ data: null, error: { message: "down" } })

    expect(rewrittenTo(await proxy(request("/admin/events")))).toBe("http://localhost:3100/_not-found")
  })

  it.each([
    ["admin", "/admin/settings"],
    ["admin", "/admin/events/1/edit"],
    ["manager", "/admin/events"],
    ["manager", "/admin/analytics/export"],
  ])("lets an %s through to %s", async (role, path) => {
    signedInAs(role)

    const response = await proxy(request(path))

    expect(rewrittenTo(response)).toBeNull()
    expect(response.headers.get("x-middleware-next")).toBe("1")
  })

  it("looks nothing up outside the staff pages", async () => {
    signedInAs("volunteer")

    for (const path of ["/events", "/dashboard", "/administrator", "/"]) {
      const response = await proxy(request(path))
      expect(rewrittenTo(response)).toBeNull()
    }
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it("keeps a refreshed session on the not-found answer", async () => {
    cookieWrites.value = [{ name: "sb-access-token", value: "fresh", options: { path: "/" } }]
    signedInAs("volunteer")

    const response = await proxy(request("/admin/events"))

    expect(rewrittenTo(response)).toBe("http://localhost:3100/_not-found")
    expect(response.cookies.get("sb-access-token")?.value).toBe("fresh")
  })
})
