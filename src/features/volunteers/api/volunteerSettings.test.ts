import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { db, mockGetUser, mockRole, storage } = vi.hoisted(() => ({
  db: { current: null as ReturnType<typeof import("@/test/supabaseQueryMock").createQueryMock> | null },
  mockGetUser: vi.fn(),
  mockRole: vi.fn(),
  storage: { from: vi.fn(), createSignedUploadUrl: vi.fn(), list: vi.fn(), remove: vi.fn() },
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => db.current!.from(table),
    storage: { from: storage.from },
  })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: (...args: unknown[]) => mockRole(...args) }))

import {
  getMyAvatarPath,
  getMyName,
  getMySettings,
  prepareAvatarUpload,
  setMyAvatar,
  updateMyBio,
  updateMyNotificationPreferences,
} from "./volunteerSettings"

const ok = (data: unknown) => ({ data, error: null })
const NEW = "volunteer-1/11111111-2222-4333-8444-555555555555.png"
const OLD = "volunteer-1/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg"
const volunteer = { id: "volunteer-1", avatar_path: OLD, notification_preferences: { email: false, digest: "weekly" } }

beforeEach(() => {
  vi.clearAllMocks()
  db.current = createQueryMock()
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockRole.mockResolvedValue("volunteer")
  storage.from.mockReturnValue(storage)
  storage.createSignedUploadUrl.mockResolvedValue({ data: { token: "token-1" }, error: null })
  storage.list.mockResolvedValue({ data: [], error: null })
  storage.remove.mockResolvedValue({ data: [], error: null })
})

describe("getMySettings", () => {
  it("reads the avatar, bio and switches, filling in the defaults", async () => {
    db.current!.respond("volunteers.select", ok({ avatar_path: OLD, bio: "Hi", notification_preferences: {} }))

    await expect(getMySettings()).resolves.toEqual({
      ok: true,
      data: {
        volunteer: { avatarPath: OLD, bio: "Hi", notifications: { email: true, text: false } },
        canDeleteAccount: true,
      },
    })
    expect(argsOf(db.current!.find("volunteers.select")[0], "eq")).toEqual(["user_id", "user-1"])
  })

  it("doesn't offer account deletion to staff", async () => {
    mockRole.mockResolvedValue("manager")
    db.current!.respond("volunteers.select", ok(null))

    await expect(getMySettings()).resolves.toEqual({ ok: true, data: { volunteer: null, canDeleteAccount: false } })
  })

  it("needs a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(getMySettings()).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })
})

describe("getMyAvatarPath", () => {
  it("is the saved path, or null when it can't be read", async () => {
    db.current!.respond("volunteers.select", ok({ avatar_path: OLD }))
    await expect(getMyAvatarPath()).resolves.toBe(OLD)

    db.current!.respond("volunteers.select", { data: null, error: { code: "XX000", message: "down" } })
    await expect(getMyAvatarPath()).resolves.toBeNull()
  })
})

describe("getMyName", () => {
  it("is the name on the user row, or null when it is blank or can't be read", async () => {
    db.current!.respond("users.select", ok({ first_name: " Samantha ", last_name: "Lee" }))
    await expect(getMyName()).resolves.toEqual({ firstName: "Samantha", lastName: "Lee" })
    expect(argsOf(db.current!.find("users.select")[0], "eq")).toEqual(["id", "user-1"])

    db.current!.respond("users.select", ok({ first_name: " ", last_name: null }))
    await expect(getMyName()).resolves.toBeNull()

    db.current!.respond("users.select", { data: null, error: { code: "XX000", message: "down" } })
    await expect(getMyName()).resolves.toBeNull()
  })
})

describe("prepareAvatarUpload", () => {
  it("refuses anything but a JPG, PNG or WebP of 2 MB or less, before reading anything", async () => {
    await expect(prepareAvatarUpload({ type: "image/gif", size: 10 })).resolves.toMatchObject({
      ok: false,
      error: { type: "validation", fieldErrors: { type: ["Choose a JPG, PNG or WebP image"] } },
    })
    await expect(prepareAvatarUpload({ type: "image/png", size: 2 * 1024 * 1024 + 1 })).resolves.toMatchObject({
      ok: false,
      error: { type: "validation", fieldErrors: { size: ["Choose an image of 2 MB or less"] } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("signs an upload to a name it picks in the volunteer's own folder", async () => {
    db.current!.respond("volunteers.select", ok(volunteer))

    const result = await prepareAvatarUpload({ type: "image/png", size: 1000 })

    expect(result.ok && result.data.path).toMatch(/^volunteer-1\/[0-9a-f-]{36}\.png$/)
    expect(storage.from).toHaveBeenCalledWith("avatars")
  })

  it("has nowhere to keep an avatar before onboarding", async () => {
    db.current!.respond("volunteers.select", ok(null))

    await expect(prepareAvatarUpload({ type: "image/png", size: 1000 })).resolves.toEqual({
      ok: false,
      error: { type: "no-profile" },
    })
  })
})

describe("setMyAvatar", () => {
  it("makes the uploaded image the avatar and removes the old file", async () => {
    db.current!.respond("volunteers.select", ok(volunteer))
    db.current!.respond("volunteers.update", ok(null))
    storage.list.mockResolvedValue({
      data: [{ name: NEW.split("/")[1], metadata: { size: 1000, mimetype: "image/png" } }],
      error: null,
    })

    await expect(setMyAvatar(NEW)).resolves.toEqual({ ok: true, data: { avatarPath: NEW } })
    const update = db.current!.find("volunteers.update")[0]
    expect(argsOf(update, "update")).toEqual([{ avatar_path: NEW }])
    expect(argsOf(update, "eq")).toEqual(["id", "volunteer-1"])
    expect(storage.remove).toHaveBeenCalledWith([OLD])
  })

  it("refuses a path it didn't hand out", async () => {
    db.current!.respond("volunteers.select", ok(volunteer))

    await expect(setMyAvatar("volunteer-2/11111111-2222-4333-8444-555555555555.png")).resolves.toMatchObject({
      ok: false,
      error: { type: "validation" },
    })
    expect(db.current!.find("volunteers.update")).toHaveLength(0)
  })

  it("refuses, and removes, a file storage doesn't hold as a small image", async () => {
    db.current!.respond("volunteers.select", ok(volunteer))
    storage.list.mockResolvedValue({
      data: [{ name: NEW.split("/")[1], metadata: { size: 3 * 1024 * 1024, mimetype: "image/png" } }],
      error: null,
    })

    await expect(setMyAvatar(NEW)).resolves.toMatchObject({ ok: false, error: { type: "validation" } })
    expect(storage.remove).toHaveBeenCalledWith([NEW])
    expect(db.current!.find("volunteers.update")).toHaveLength(0)
  })

  it("takes the avatar away", async () => {
    db.current!.respond("volunteers.select", ok(volunteer))
    db.current!.respond("volunteers.update", ok(null))

    await expect(setMyAvatar(null)).resolves.toEqual({ ok: true, data: { avatarPath: null } })
    expect(argsOf(db.current!.find("volunteers.update")[0], "update")).toEqual([{ avatar_path: null }])
    expect(storage.remove).toHaveBeenCalledWith([OLD])
  })
})

describe("updateMyBio", () => {
  it("saves a trimmed bio, and blank as none", async () => {
    db.current!.respond("volunteers.select", ok(volunteer), ok(volunteer))
    db.current!.respond("volunteers.update", ok(null), ok(null))

    await expect(updateMyBio("  Here to help  ")).resolves.toEqual({ ok: true, data: { bio: "Here to help" } })
    await expect(updateMyBio("   ")).resolves.toEqual({ ok: true, data: { bio: null } })
    expect(argsOf(db.current!.find("volunteers.update")[1], "update")).toEqual([{ bio: null }])
  })

  it("keeps to 160 characters", async () => {
    await expect(updateMyBio("x".repeat(161))).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { bio: ["Keep your bio to 160 characters or fewer"] } },
    })
  })
})

describe("updateMyNotificationPreferences", () => {
  it("saves the switches beside any other stored keys", async () => {
    db.current!.respond("volunteers.select", ok(volunteer))
    db.current!.respond("volunteers.update", ok(null))

    await expect(updateMyNotificationPreferences({ email: true, text: true })).resolves.toEqual({
      ok: true,
      data: { email: true, text: true },
    })
    expect(argsOf(db.current!.find("volunteers.update")[0], "update")).toEqual([
      { notification_preferences: { email: true, text: true, digest: "weekly" } },
    ])
  })

  it("refuses anything but the two switches", async () => {
    await expect(updateMyNotificationPreferences({ email: "yes" })).resolves.toMatchObject({
      ok: false,
      error: { type: "validation" },
    })
  })
})
