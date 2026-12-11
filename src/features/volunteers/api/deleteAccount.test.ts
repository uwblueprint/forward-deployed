import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockRole, mockRpc, mockSignOut, mockRemove, mockSecretClient } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockRole: vi.fn(),
  mockRpc: vi.fn(),
  mockSignOut: vi.fn(),
  mockRemove: vi.fn(),
  mockSecretClient: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser, signOut: mockSignOut },
    rpc: (...args: unknown[]) => mockRpc(...args),
  })),
}))
vi.mock("@/lib/user-role", () => ({ getUserRole: (...args: unknown[]) => mockRole(...args) }))
// The real module is server-only and reads the secret key.
vi.mock("@/lib/supabase/admin", () => ({ createSecretSupabaseClient: () => mockSecretClient() }))

import { deleteMyAccount } from "./deleteAccount"

beforeEach(() => {
  vi.clearAllMocks()
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockRole.mockResolvedValue("volunteer")
  mockRpc.mockResolvedValue({ data: [], error: null })
  mockSignOut.mockResolvedValue({ error: null })
  mockRemove.mockResolvedValue({ data: [], error: null })
  mockSecretClient.mockReturnValue({ storage: { from: (bucket: string) => ({ remove: (paths: string[]) => mockRemove(bucket, paths) }) } })
})

describe("deleteMyAccount", () => {
  it("asks for the typed confirmation first", async () => {
    await expect(deleteMyAccount("delete")).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { confirmation: ["Type DELETE to confirm"] } },
    })
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it("deletes the account, removes its files bucket by bucket, and signs out", async () => {
    mockRpc.mockResolvedValue({
      data: [
        { bucket_id: "avatars", name: "v1/a.png" },
        { bucket_id: "registration-files", name: "v1/b.pdf" },
        { bucket_id: "registration-files", name: "v1/c.pdf" },
      ],
      error: null,
    })

    await expect(deleteMyAccount("DELETE")).resolves.toEqual({ ok: true, data: null })
    expect(mockRpc).toHaveBeenCalledWith("delete_my_account")
    expect(mockRemove).toHaveBeenCalledWith("avatars", ["v1/a.png"])
    expect(mockRemove).toHaveBeenCalledWith("registration-files", ["v1/b.pdf", "v1/c.pdf"])
    expect(mockSignOut).toHaveBeenCalledWith({ scope: "local" })
  })

  it("still reports success when a file can't be removed: the account is gone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    mockRpc.mockResolvedValue({ data: [{ bucket_id: "avatars", name: "v1/a.png" }], error: null })
    mockRemove.mockResolvedValue({ data: null, error: { message: "storage down" } })

    await expect(deleteMyAccount("DELETE")).resolves.toEqual({ ok: true, data: null })
    expect(mockSignOut).toHaveBeenCalled()
  })

  it("refuses staff without calling the database", async () => {
    mockRole.mockResolvedValue("admin")

    await expect(deleteMyAccount("DELETE")).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it("maps the database's refusal to forbidden, and keeps the session", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Admins and managers cannot…" } })

    await expect(deleteMyAccount("DELETE")).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(mockSignOut).not.toHaveBeenCalled()
    expect(mockSecretClient).not.toHaveBeenCalled()
  })

  it("hides the database's own message on any other failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    mockRpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "relation secret" } })

    await expect(deleteMyAccount("DELETE")).resolves.toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })

  it("needs a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(deleteMyAccount("DELETE")).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })
})
