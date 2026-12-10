import { z } from "zod"

import { publicFileUrl } from "@/lib/storage"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { isUploadPath, prepareSignedUpload, storedFile, type UploadSlot } from "@/lib/uploads"

import { fromDatabaseError, getAdminContext, type SettingsResult } from "./adminContext"

/** The organization's two files: the onboarding side panel's photo and the waiver applicants sign. */
export const ORGANIZATION_FILE_KINDS = ["onboarding-image", "waiver"] as const
export type OrganizationFileKind = (typeof ORGANIZATION_FILE_KINDS)[number]

const MAX_BYTES = 5 * 1024 * 1024

// The buckets' own limits (supabase/migrations/20261210050000_… and 20261210020000_waivers.sql).
const RULES = {
  "onboarding-image": {
    bucket: "org-assets",
    column: "onboarding_image_path",
    types: ["image/jpeg", "image/png", "image/webp"],
    typeMessage: "Choose a JPG, PNG or WebP image",
    sizeMessage: "Choose an image of 5 MB or less",
  },
  waiver: {
    bucket: "waivers",
    column: "waiver_path",
    types: ["application/pdf"],
    typeMessage: "Choose a PDF",
    sizeMessage: "Choose a PDF of 5 MB or less",
  },
} as const

const kindSchema = z.enum(ORGANIZATION_FILE_KINDS)

const uploadRequestSchema = z.object({
  kind: kindSchema,
  contentType: z.string(),
  size: z.number().int().nonnegative(),
})

/** What a saved file looks like to the settings page. */
export type OrganizationFile = { kind: OrganizationFileKind; path: string; url: string | null }

function sizeOrTypeProblem(kind: OrganizationFileKind, contentType: string, size: number): string | null {
  const rules = RULES[kind]
  if (!(rules.types as readonly string[]).includes(contentType)) return rules.typeMessage
  if (size === 0) return "That file is empty"
  if (size > MAX_BYTES) return rules.sizeMessage
  return null
}

function fileError(message: string) {
  return { ok: false as const, error: { type: "validation" as const, fieldErrors: { file: [message] } } }
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Admin-only, like the organizations update policy and the buckets' upload
 * rules. Uploading is three steps (see src/lib/uploads.ts): ask for a slot
 * with the file's type and size, send the file to it from the browser, then
 * save the slot's path here, which checks the file before the organization
 * points at it.
 */

/** A one-time upload slot in the organization's folder, for a file of this type and size. */
export async function prepareOrganizationFileUpload(input: unknown): Promise<SettingsResult<UploadSlot>> {
  const parsed = uploadRequestSchema.safeParse(input)
  if (!parsed.success) return fileError("Choose a file")
  const { kind, contentType, size } = parsed.data
  const problem = sizeOrTypeProblem(kind, contentType, size)
  if (problem) return fileError(problem)

  const context = await getAdminContext()
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  const slot = await prepareSignedUpload(supabase, RULES[kind].bucket, organizationId, contentType)
  if (!slot) return { ok: false, error: backendError("settings/organizationFiles", "no upload slot") }
  return { ok: true, data: slot }
}

/**
 * Points the organization at an uploaded file, after checking it is a file
 * we named in its folder, of an allowed type and size. The file it replaces
 * is removed.
 */
export async function saveOrganizationFile(kind: unknown, path: unknown): Promise<SettingsResult<OrganizationFile>> {
  const parsedKind = kindSchema.safeParse(kind)
  if (!parsedKind.success) return fileError("Choose a file")
  const rules = RULES[parsedKind.data]

  const context = await getAdminContext()
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  if (!isUploadPath(path, organizationId)) return fileError("Upload the file again")

  const file = await storedFile(supabase, rules.bucket, path)
  if (!file) return fileError("The upload didn't finish. Try again.")
  const problem = sizeOrTypeProblem(parsedKind.data, file.contentType, file.size)
  if (problem) {
    await supabase.storage.from(rules.bucket).remove([path])
    return fileError(problem)
  }

  const { data: current, error: readError } = await supabase
    .from("organizations")
    .select("onboarding_image_path, waiver_path")
    .eq("id", organizationId)
    .maybeSingle()
  if (readError) return { ok: false, error: fromDatabaseError(readError) }
  if (!current) return { ok: false, error: { type: "not-found" } }

  const { data, error } = await supabase
    .from("organizations")
    .update(rules.column === "waiver_path" ? { waiver_path: path } : { onboarding_image_path: path })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle()
  if (error) return { ok: false, error: fromDatabaseError(error) }
  if (!data) return { ok: false, error: { type: "not-found" } }

  const previous = current[rules.column]
  // Best effort: an orphaned file is only clutter, and nothing points at it now.
  if (previous && previous !== path) await supabase.storage.from(rules.bucket).remove([previous])

  return { ok: true, data: { kind: parsedKind.data, path, url: organizationFileUrl(parsedKind.data, path) } }
}

/** Takes the file away: onboarding goes back to the built-in photo, or stops asking for a waiver. */
export async function removeOrganizationFile(kind: unknown): Promise<SettingsResult<{ kind: OrganizationFileKind }>> {
  const parsedKind = kindSchema.safeParse(kind)
  if (!parsedKind.success) return { ok: false, error: { type: "not-found" } }
  const rules = RULES[parsedKind.data]

  const context = await getAdminContext()
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  const { data: current, error: readError } = await supabase
    .from("organizations")
    .select("onboarding_image_path, waiver_path")
    .eq("id", organizationId)
    .maybeSingle()
  if (readError) return { ok: false, error: fromDatabaseError(readError) }
  if (!current) return { ok: false, error: { type: "not-found" } }

  const { error } = await supabase
    .from("organizations")
    .update(rules.column === "waiver_path" ? { waiver_path: null } : { onboarding_image_path: null })
    .eq("id", organizationId)
  if (error) return { ok: false, error: fromDatabaseError(error) }

  const previous = current[rules.column]
  if (previous) await supabase.storage.from(rules.bucket).remove([previous])

  return { ok: true, data: { kind: parsedKind.data } }
}

function organizationFileUrl(kind: OrganizationFileKind, path: string): string | null {
  // The photo is public (onboarding shows it before anyone is approved); the waiver opens through a signed link.
  return kind === "onboarding-image" ? publicFileUrl("org-assets", path) : null
}

export type WaiverLinkError = { type: "unauthenticated" } | { type: "not-found" } | { type: "backend"; message: string }

/** Long enough to follow the redirect, short enough that a copied link is soon useless. */
const WAIVER_LINK_SECONDS = 60

/**
 * A short-lived download link to the organization's blank waiver, for any
 * member: staff checking it, and applicants who sign it while onboarding.
 * Not found when the organization has none.
 */
export async function getOrganizationWaiverUrl(): Promise<Result<string, WaiverLinkError>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  // RLS returns only the caller's own organization.
  const { data: membership, error } = await supabase
    .from("memberships")
    .select("organization:organizations(waiver_path)")
    .eq("user_id", user.id)
    .maybeSingle()
  if (error) return { ok: false, error: backendError("settings/organizationFiles", error) }
  const path = membership?.organization?.waiver_path
  if (!path) return { ok: false, error: { type: "not-found" } }

  const { data: link } = await supabase.storage
    .from("waivers")
    .createSignedUrl(path, WAIVER_LINK_SECONDS, { download: "waiver.pdf" })
  if (!link?.signedUrl) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data: link.signedUrl }
}
