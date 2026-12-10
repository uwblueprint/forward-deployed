import { z } from "zod"

/** The bio's limit, the database's own (volunteers_bio_length). */
export const BIO_MAX_LENGTH = 160

/** 2 MB, the avatars bucket's limit. */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024

export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"] as const

/** One line about the volunteer; blank clears it. */
export const bioSchema = z
  .string()
  .trim()
  .max(BIO_MAX_LENGTH, { message: `Keep your bio to ${BIO_MAX_LENGTH} characters or fewer` })
  .transform((bio) => bio || null)

/** The image the browser is about to upload as an avatar. */
export const avatarFileSchema = z.object({
  type: z.enum(AVATAR_TYPES, { message: "Choose a JPG, PNG or WebP image" }),
  size: z
    .number()
    .int()
    .positive({ message: "That image is empty. Choose another" })
    .max(AVATAR_MAX_BYTES, { message: "Choose an image of 2 MB or less" }),
})

/**
 * The Settings modal's "Email notifications" switches, saved in
 * volunteers.notification_preferences (a JSON object the app defines).
 */
export const notificationPreferencesSchema = z.object({
  email: z.boolean(),
  text: z.boolean(),
})

export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>

/**
 * What an empty object means: email reminders on (the design draws both
 * switches on), texts off until the volunteer opts in.
 */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = { email: true, text: false }

/** Reads the stored JSON leniently: a missing or odd value falls back to the default. */
export function readNotificationPreferences(stored: unknown): NotificationPreferences {
  const value = stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {}
  return {
    email: typeof value.email === "boolean" ? value.email : DEFAULT_NOTIFICATION_PREFERENCES.email,
    text: typeof value.text === "boolean" ? value.text : DEFAULT_NOTIFICATION_PREFERENCES.text,
  }
}

/** What the volunteer types to confirm deleting their account. */
export const DELETE_ACCOUNT_CONFIRMATION = "DELETE"

export const deleteAccountConfirmationSchema = z.literal(DELETE_ACCOUNT_CONFIRMATION, {
  message: `Type ${DELETE_ACCOUNT_CONFIRMATION} to confirm`,
})

/** Why an image can't be an avatar, or null when it can. Checked in the browser first; the server checks again. */
export function avatarFileProblem(file: { type: string; size: number }): string | null {
  const parsed = avatarFileSchema.safeParse({ type: file.type, size: file.size })
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? "Choose another image")
}
