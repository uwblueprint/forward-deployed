import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockRequireRole, mockListMembers, mockListUnusedInvites, NotFoundError } = vi.hoisted(() => {
  class NotFoundError extends Error {
    constructor() {
      super("not-found")
    }
  }

  return {
    mockRequireRole: vi.fn(),
    mockListMembers: vi.fn(),
    mockListUnusedInvites: vi.fn(),
    NotFoundError,
  }
})

vi.mock("@/features/auth", () => ({ requireRole: mockRequireRole }))
vi.mock("@/features/team", () => ({
  listMembers: mockListMembers,
  listUnusedInvites: mockListUnusedInvites,
  InviteForm: () => null,
  InviteList: () => null,
  MembersTable: () => null,
  RoleExplainer: () => null,
}))

import { TeamSettings } from "./TeamSettings"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("TeamSettings", () => {
  it("doesn't fetch members or invites when requireRole rejects a manager", async () => {
    mockRequireRole.mockRejectedValue(new NotFoundError())

    await expect(TeamSettings()).rejects.toThrow(NotFoundError)

    expect(mockRequireRole).toHaveBeenCalledWith("admin")
    expect(mockListMembers).not.toHaveBeenCalled()
    expect(mockListUnusedInvites).not.toHaveBeenCalled()
  })

  it("fetches members and invites once an admin passes the check", async () => {
    mockRequireRole.mockResolvedValue({ id: "user-1" })
    mockListMembers.mockResolvedValue({ ok: true, data: [] })
    mockListUnusedInvites.mockResolvedValue({ ok: true, data: [] })

    await TeamSettings()

    expect(mockListMembers).toHaveBeenCalled()
    expect(mockListUnusedInvites).toHaveBeenCalled()
  })
})
