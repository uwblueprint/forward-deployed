import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockSetUserRole, mockCreateInvitation, mockRevokeInvitation, mockRevalidatePath } = vi.hoisted(() => ({
  mockSetUserRole: vi.fn(),
  mockCreateInvitation: vi.fn(),
  mockRevokeInvitation: vi.fn(),
  mockRevalidatePath: vi.fn(),
}))

vi.mock("./setUserRole", () => ({ setUserRole: mockSetUserRole }))
vi.mock("./createInvitation", () => ({ createInvitation: mockCreateInvitation }))
vi.mock("./revokeInvitation", () => ({ revokeInvitation: mockRevokeInvitation }))
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }))

import { createInvitationAction, revokeInvitationAction, setUserRoleAction } from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("setUserRoleAction", () => {
  it("passes through an ok result and revalidates the team page", async () => {
    mockSetUserRole.mockResolvedValue({ ok: true })

    const result = await setUserRoleAction("user-1", "manager")

    expect(mockSetUserRole).toHaveBeenCalledWith("user-1", "manager")
    expect(result).toEqual({ ok: true })
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/settings/team")
  })

  it("passes through a failed result without revalidating", async () => {
    mockSetUserRole.mockResolvedValue({ ok: false, reason: "self" })

    const result = await setUserRoleAction("user-1", "manager")

    expect(result).toEqual({ ok: false, reason: "self" })
    expect(mockRevalidatePath).not.toHaveBeenCalled()
  })
})

describe("createInvitationAction", () => {
  it("passes through an ok result and revalidates the team page", async () => {
    mockCreateInvitation.mockResolvedValue({ ok: true, invitationId: "inv-1", invitePath: "/auth/invite?token=abc" })

    const result = await createInvitationAction("person@example.com", "volunteer")

    expect(mockCreateInvitation).toHaveBeenCalledWith("person@example.com", "volunteer")
    expect(result).toEqual({ ok: true, invitationId: "inv-1", invitePath: "/auth/invite?token=abc" })
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/settings/team")
  })

  it("passes through a failed result without revalidating", async () => {
    mockCreateInvitation.mockResolvedValue({ ok: false, reason: "already-member" })

    const result = await createInvitationAction("person@example.com", "volunteer")

    expect(result).toEqual({ ok: false, reason: "already-member" })
    expect(mockRevalidatePath).not.toHaveBeenCalled()
  })
})

describe("revokeInvitationAction", () => {
  it("passes through an ok result and revalidates the team page", async () => {
    mockRevokeInvitation.mockResolvedValue({ ok: true })

    const result = await revokeInvitationAction("inv-1")

    expect(mockRevokeInvitation).toHaveBeenCalledWith("inv-1")
    expect(result).toEqual({ ok: true })
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/settings/team")
  })

  it("passes through a failed result without revalidating", async () => {
    mockRevokeInvitation.mockResolvedValue({ ok: false, reason: "not-found" })

    const result = await revokeInvitationAction("inv-1")

    expect(result).toEqual({ ok: false, reason: "not-found" })
    expect(mockRevalidatePath).not.toHaveBeenCalled()
  })
})
