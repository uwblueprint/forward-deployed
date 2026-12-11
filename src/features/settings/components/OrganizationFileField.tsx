"use client"

import { useRouter } from "next/navigation"
import { useId, useRef, useState, useTransition } from "react"
import { UploadIcon } from "lucide-react"

import { DocumentLink } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

import {
  prepareOrganizationFileUploadAction,
  removeOrganizationFileAction,
  saveOrganizationFileAction,
} from "../api/actions"
import type { SettingsError } from "../api/adminContext"
import {
  ORGANIZATION_FILE_RULES,
  organizationFileProblem,
  type OrganizationFileKind,
} from "../schemas/organizationFileRules"
import { FormAlert, errorMessage, fieldErrorsOf } from "./formHelpers"

const NOUN = { "onboarding-image": "image", waiver: "waiver" } as const

/** A refused upload says what's wrong with the file when that's the reason. */
function uploadErrorMessage(error: SettingsError): string {
  return fieldErrorsOf(error).file?.[0] ?? errorMessage(error)
}

export type OrganizationFileFieldProps = {
  kind: OrganizationFileKind
  /** The field's name, e.g. "Onboarding image". */
  label: string
  /** What it's for and what files it takes. */
  description: string
  /** The photo's address, to preview it; null when there's none. */
  imageUrl?: string | null
  /** For the waiver: where staff open the current file, or null when there's none. */
  fileHref?: string | null
}

/**
 * Uploads, replaces or removes one of the organization's files. Saves
 * straight away, apart from the settings form: the server names the file and
 * signs the upload, the browser sends it to storage, then the server checks it
 * and points the organization at it.
 */
export function OrganizationFileField({ kind, label, description, imageUrl = null, fileHref = null }: OrganizationFileFieldProps) {
  const router = useRouter()
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const rules = ORGANIZATION_FILE_RULES[kind]
  const noun = NOUN[kind]
  const hasFile = kind === "onboarding-image" ? Boolean(imageUrl) : Boolean(fileHref)

  function upload(file: File) {
    const problem = organizationFileProblem(kind, file.type, file.size)
    if (problem) return setError(problem)

    setError(null)
    startTransition(async () => {
      const slot = await prepareOrganizationFileUploadAction({ kind, contentType: file.type, size: file.size })
      if (!slot.ok) return setError(uploadErrorMessage(slot.error))

      const { error: uploadError } = await createBrowserSupabaseClient()
        .storage.from(rules.bucket)
        .uploadToSignedUrl(slot.data.path, slot.data.token, file, { contentType: file.type })
      if (uploadError) return setError(`Couldn't upload the ${noun}. Try again.`)

      const saved = await saveOrganizationFileAction(kind, slot.data.path)
      if (!saved.ok) return setError(uploadErrorMessage(saved.error))

      toast.success(`${label} saved`)
      startTransition(() => router.refresh())
    })
  }

  function remove() {
    setError(null)
    startTransition(async () => {
      const result = await removeOrganizationFileAction(kind)
      if (!result.ok) return setError(errorMessage(result.error))
      toast.success(`${label} removed`)
      startTransition(() => router.refresh())
    })
  }

  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-description`} className="flex flex-col gap-2">
      <span id={`${id}-label`} className="text-body-sm font-medium">
        {label}
      </span>
      <p id={`${id}-description`} className="text-body-sm text-muted-foreground">
        {description}
      </p>

      {kind === "onboarding-image" && imageUrl && (
        // Shown in black and white, as onboarding shows it. A stored file on another host, so not next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt="The current onboarding image"
          className="h-40 w-full max-w-sm rounded-xl border border-border object-cover grayscale"
        />
      )}
      {kind === "waiver" && fileHref && <DocumentLink href={fileHref} name="Waiver" detail="PDF" />}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => inputRef.current?.click()}>
          <UploadIcon aria-hidden />
          {pending ? "Saving…" : hasFile ? `Replace ${noun}` : `Upload ${noun}`}
        </Button>
        {hasFile && (
          <Button type="button" variant="ghost" disabled={pending} onClick={remove}>
            Remove {noun}
          </Button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={rules.types.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-label={`${label} file`}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file) upload(file)
        }}
      />

      <FormAlert message={error} />
    </div>
  )
}
