import { z } from "zod"

import { getUserRole } from "@/features/auth"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"
import { BACKEND_ERROR_MESSAGE, backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"
import { isUploadPath, prepareSignedUpload, storedFile, type UploadSlot } from "@/lib/uploads"

import {
  AVATAR_MAX_BYTES,
  AVATAR_TYPES,
  avatarFileSchema,
  bioSchema,
  notificationPreferencesSchema,
  readNotificationPreferences,
  type NotificationPreferences,
} from "../schemas/volunteerSettingsSchema"

export type VolunteerSettingsError =
  | { type: "unauthenticated" }
  /** No volunteer profile yet: these settings live on it. */
  | { type: "no-profile" }
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "backend"; message: string }

export type VolunteerSettingsResult<T> = Result<T, VolunteerSettingsError>

/** The Settings modal's own values, beyond name, phone, location and availability (getMyProfile). */
export interface MySettings {
  /** Null before onboarding: there is no volunteer profile to keep them on yet. */
  volunteer: {
    avatarPath: string | null
    bio: string | null
    notifications: NotificationPreferences
  } | null
  /** Admins and managers can't delete their own account (delete_my_account refuses), so they aren't offered it. */
  canDeleteAccount: boolean
}

async function myVolunteer() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const { data, error } = await supabase
    .from("volunteers")
    .select("id, avatar_path, notification_preferences")
    .eq("user_id", user.id)
    .maybeSingle()
  if (error) return { ok: false as const, error: backendError("volunteers/volunteerSettings", error) }
  if (!data) return { ok: false as const, error: { type: "no-profile" as const } }
  return { ok: true as const, supabase, volunteer: data }
}

function validation(error: z.ZodError) {
  return { ok: false as const, error: { type: "validation" as const, fieldErrors: z.flattenError(error).fieldErrors } }
}

/**
 * Plain server-side functions - not Server Actions. Call them from a Server
 * Component or inside a Server Action; do not add "use server" here.
 *
 * Each works on the caller's own volunteer profile only: the row is found by
 * the session's user id, never by an id from the request, and RLS
 * ("volunteers: update self") holds the writes to it.
 */
export async function getMySettings(): Promise<VolunteerSettingsResult<MySettings>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const [volunteerResult, role] = await Promise.all([
    supabase
      .from("volunteers")
      .select("avatar_path, bio, notification_preferences")
      .eq("user_id", user.id)
      .maybeSingle(),
    getUserRole(user),
  ])
  if (volunteerResult.error) return { ok: false, error: backendError("volunteers/volunteerSettings", volunteerResult.error) }

  const volunteer = volunteerResult.data
  return {
    ok: true,
    data: {
      volunteer: volunteer
        ? {
            avatarPath: volunteer.avatar_path,
            bio: volunteer.bio,
            notifications: readNotificationPreferences(volunteer.notification_preferences),
          }
        : null,
      canDeleteAccount: !isStaffRole(role),
    },
  }
}

/**
 * The signed-in volunteer's own avatar file, for the sidebar's account menu.
 * Null when there is none, or when it can't be read: the initials show then.
 */
export async function getMyAvatarPath(): Promise<string | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data, error } = await supabase.from("volunteers").select("avatar_path").eq("user_id", user.id).maybeSingle()
  if (error) {
    console.error("[volunteers/volunteerSettings] couldn't read the avatar", error)
    return null
  }
  return data?.avatar_path ?? null
}

/**
 * The signed-in person's name as Settings (or an admin) last saved it, for the
 * sidebar's account menu and the home page. The sign-in's own metadata keeps
 * the name given at sign-up, so it can't be used once they rename themselves.
 * Null when there is no name or it can't be read: callers fall back to the metadata.
 */
export async function getMyName(): Promise<{ firstName: string; lastName: string } | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data, error } = await supabase.from("users").select("first_name, last_name").eq("id", user.id).maybeSingle()
  if (error) {
    console.error("[volunteers/volunteerSettings] couldn't read the name", error)
    return null
  }
  const firstName = data?.first_name?.trim() ?? ""
  const lastName = data?.last_name?.trim() ?? ""
  return firstName || lastName ? { firstName, lastName } : null
}

/**
 * The first half of changing the avatar: checks the image the browser is
 * about to send (type and size, again on the server) and signs a one-time
 * upload to a name we pick in the volunteer's own folder of the public
 * avatars bucket. setMyAvatar then makes it the avatar.
 */
export async function prepareAvatarUpload(input: unknown): Promise<VolunteerSettingsResult<UploadSlot>> {
  const parsed = avatarFileSchema.safeParse(input)
  if (!parsed.success) return validation(parsed.error)

  const session = await myVolunteer()
  if (!session.ok) return session

  const slot = await prepareSignedUpload(session.supabase, "avatars", session.volunteer.id, parsed.data.type)
  if (!slot) return { ok: false, error: { type: "backend", message: BACKEND_ERROR_MESSAGE } }
  return { ok: true, data: slot }
}

/**
 * Sets the avatar to an image uploaded through prepareAvatarUpload, or
 * removes it (null). The new file must be one we named in the caller's own
 * folder and, as storage holds it, an image of 2 MB or less. The previous
 * file is removed once nothing points at it.
 */
export async function setMyAvatar(path: unknown): Promise<VolunteerSettingsResult<{ avatarPath: string | null }>> {
  const session = await myVolunteer()
  if (!session.ok) return session
  const { supabase, volunteer } = session

  if (path !== null && !isUploadPath(path, volunteer.id)) {
    return { ok: false, error: { type: "validation", fieldErrors: { avatar: ["Upload the image again"] } } }
  }
  const next: string | null = path
  if (next !== null) {
    const file = await storedFile(supabase, "avatars", next)
    const allowed = file && file.size <= AVATAR_MAX_BYTES && (AVATAR_TYPES as readonly string[]).includes(file.contentType)
    if (!allowed) {
      if (file) await supabase.storage.from("avatars").remove([next])
      return {
        ok: false,
        error: { type: "validation", fieldErrors: { avatar: ["Choose a JPG, PNG or WebP image of 2 MB or less"] } },
      }
    }
  }

  const { error } = await supabase.from("volunteers").update({ avatar_path: next }).eq("id", volunteer.id)
  if (error) return { ok: false, error: backendError("volunteers/volunteerSettings", error) }

  const previous = volunteer.avatar_path
  if (previous && previous !== next) {
    // Best effort: the profile no longer points at it, so a leftover file is only clutter.
    const { error: removeError } = await supabase.storage.from("avatars").remove([previous])
    if (removeError) console.error("[volunteers/volunteerSettings] couldn't remove the previous avatar", removeError)
  }
  return { ok: true, data: { avatarPath: next } }
}

/** The one-line bio on the Impact card. Blank clears it. */
export async function updateMyBio(input: unknown): Promise<VolunteerSettingsResult<{ bio: string | null }>> {
  const parsed = z.object({ bio: bioSchema }).safeParse({ bio: input })
  if (!parsed.success) return validation(parsed.error)

  const session = await myVolunteer()
  if (!session.ok) return session

  const { error } = await session.supabase.from("volunteers").update({ bio: parsed.data.bio }).eq("id", session.volunteer.id)
  if (error) return { ok: false, error: backendError("volunteers/volunteerSettings", error) }
  return { ok: true, data: { bio: parsed.data.bio } }
}

/**
 * The "Email notifications" switches. Kept beside any other keys already in
 * the stored object. Only the volunteer may change them (a database guard),
 * since they are their permission to be contacted. Nothing is sent from here.
 */
export async function updateMyNotificationPreferences(
  input: unknown
): Promise<VolunteerSettingsResult<NotificationPreferences>> {
  const parsed = notificationPreferencesSchema.safeParse(input)
  if (!parsed.success) return validation(parsed.error)

  const session = await myVolunteer()
  if (!session.ok) return session
  const { supabase, volunteer } = session

  const stored = volunteer.notification_preferences
  const current = stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {}
  const { error } = await supabase
    .from("volunteers")
    .update({ notification_preferences: { ...current, ...parsed.data } })
    .eq("id", volunteer.id)
  if (error) return { ok: false, error: backendError("volunteers/volunteerSettings", error) }
  return { ok: true, data: parsed.data }
}
