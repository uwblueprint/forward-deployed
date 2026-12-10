import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockGetUserRole, mockRpc } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockGetUserRole: vi.fn(),
  mockRpc: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, rpc: mockRpc })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: mockGetUserRole }))

import { getVolunteersLastActive } from "./lastActive"

beforeEach(() => {
  vi.clearAllMocks()
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
  mockGetUserRole.mockResolvedValue("manager")
})

describe("getVolunteersLastActive", () => {
  it("maps each volunteer in the organization to their latest attended event, null for never", async () => {
    mockRpc.mockResolvedValue({
      data: [
        { volunteer_id: "v1", last_active: "2026-10-01T14:00:00+00:00" },
        { volunteer_id: "v2", last_active: null },
      ],
      error: null,
    })

    await expect(getVolunteersLastActive()).resolves.toEqual({
      ok: true,
      data: { v1: "2026-10-01T14:00:00+00:00", v2: null },
    })
    expect(mockRpc).toHaveBeenCalledWith("volunteer_last_active", {})
  })

  it("asks about just the given volunteers", async () => {
    mockRpc.mockResolvedValue({ data: [], error: null })
    await getVolunteersLastActive(["v1"])
    expect(mockRpc).toHaveBeenCalledWith("volunteer_last_active", { target_volunteer_ids: ["v1"] })
  })

  it("is for staff only", async () => {
    mockGetUserRole.mockResolvedValue("volunteer")
    await expect(getVolunteersLastActive()).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it("reports a failed lookup as a backend error", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom" } })
    await expect(getVolunteersLastActive()).resolves.toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})
