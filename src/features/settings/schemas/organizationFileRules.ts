/** The organization's two files: the onboarding side panel's photo and the waiver applicants sign. */
export const ORGANIZATION_FILE_KINDS = ["onboarding-image", "waiver"] as const
export type OrganizationFileKind = (typeof ORGANIZATION_FILE_KINDS)[number]

const MAX_BYTES = 5 * 1024 * 1024

// The buckets' own limits (supabase/migrations/20261210050000_… and 20261210020000_waivers.sql),
// checked in the browser before uploading and on the server before saving.
export const ORGANIZATION_FILE_RULES = {
  "onboarding-image": {
    bucket: "org-assets",
    types: ["image/jpeg", "image/png", "image/webp"],
    typeMessage: "Choose a JPG, PNG or WebP image",
    sizeMessage: "Choose an image of 5 MB or less",
  },
  waiver: {
    bucket: "waivers",
    types: ["application/pdf"],
    typeMessage: "Choose a PDF",
    sizeMessage: "Choose a PDF of 5 MB or less",
  },
} as const

/** Why a file of this type and size can't be the organization's `kind` file, or null when it can. */
export function organizationFileProblem(kind: OrganizationFileKind, contentType: string, size: number): string | null {
  const rules = ORGANIZATION_FILE_RULES[kind]
  if (!(rules.types as readonly string[]).includes(contentType)) return rules.typeMessage
  if (size === 0) return "That file is empty"
  if (size > MAX_BYTES) return rules.sizeMessage
  return null
}
