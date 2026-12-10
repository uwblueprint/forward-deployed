"use client"

import { useRef, useState } from "react"
import { UploadIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

import { prepareSignedWaiverUploadAction } from "../api/actions"
import { SIGNED_WAIVER_TYPES, signedWaiverKind, signedWaiverProblem, type SignedWaiverFile } from "../utils/signedWaiver"
import { ResumeAttachment } from "./ResumeUpload"

/** Opens the organization's blank waiver through a fresh signed link. */
export const WAIVER_DOWNLOAD_HREF = "/volunteers/onboarding/waiver"

export interface WaiverUploadProps {
  value: SignedWaiverFile | null
  onChange: (file: SignedWaiverFile | null) => void
  disabled?: boolean
  error?: string
}

/**
 * The organization's waiver on the Questions step, under the resume. The
 * designers' comment on 1182:2352 asks for one: download the document, then
 * upload a signed copy. Laid out like the resume row: label and helper (with
 * the download link) on the left, Upload or the attached file on the right.
 * The server names and checks the upload (src/lib/uploads.ts); a PDF or a
 * photo of the signed paper, 5 MB or less.
 */
export function WaiverUpload({ value, onChange, disabled, error }: WaiverUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  async function handleFile(file: File) {
    const problem = signedWaiverProblem(file.type, file.size)
    if (problem) {
      setUploadError(problem)
      return
    }

    setUploadError(null)
    setUploading(true)
    try {
      const slot = await prepareSignedWaiverUploadAction({ contentType: file.type, size: file.size })
      if (!slot.ok) {
        setUploadError(
          slot.error.type === "validation"
            ? (slot.error.fieldErrors.waiver?.[0] ?? "Attach the signed waiver again")
            : slot.error.type === "unauthenticated"
              ? "Your session has expired. Sign in again to finish onboarding."
              : "Couldn't upload the waiver. Try again."
        )
        return
      }
      const { error: uploadErr } = await createBrowserSupabaseClient()
        .storage.from("signed-waivers")
        .uploadToSignedUrl(slot.data.path, slot.data.token, file, { contentType: file.type })
      if (uploadErr) {
        setUploadError("Couldn't upload the waiver. Try again.")
        return
      }
      onChange({ path: slot.data.path, name: file.name, size: file.size })
    } catch {
      setUploadError("Couldn't upload the waiver. Try again.")
    } finally {
      setUploading(false)
    }
  }

  function remove() {
    // Best-effort: a copy that's never submitted is only clutter, and the bucket lets its owner remove it.
    if (value) void createBrowserSupabaseClient().storage.from("signed-waivers").remove([value.path])
    onChange(null)
    if (inputRef.current) inputRef.current.value = ""
  }

  const message = uploadError ?? error ?? undefined
  const errorId = message ? "waiver-error" : undefined
  const describedBy = ["waiver-description", errorId].filter(Boolean).join(" ")

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex flex-col">
          <Label htmlFor="waiver-upload" className="gap-0.5">
            Waiver
            <span aria-hidden className="text-danger">
              *
            </span>
          </Label>
          <p id="waiver-description" className="text-body-sm text-muted-foreground">
            <a href={WAIVER_DOWNLOAD_HREF} className="text-brand underline underline-offset-2 hover:no-underline">
              Download the waiver
            </a>
            , sign it, and attach the signed copy as a PDF or photo.
          </p>
        </div>

        {value ? (
          <ResumeAttachment
            file={value}
            onRemove={remove}
            disabled={disabled}
            fallbackName="Signed waiver"
            kind={signedWaiverKind(value.path)}
            removeLabel="Remove waiver"
          />
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            aria-label={uploading ? "Uploading the signed waiver" : "Upload signed waiver"}
            aria-describedby={describedBy}
          >
            <UploadIcon />
            {uploading ? "Uploading…" : "Upload"}
          </Button>
        )}
      </div>

      <input
        ref={inputRef}
        id="waiver-upload"
        type="file"
        accept={SIGNED_WAIVER_TYPES.join(",")}
        className="sr-only"
        aria-describedby={describedBy}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void handleFile(file)
        }}
      />

      {message && (
        <p id={errorId} role="alert" className="text-body-sm text-danger">
          {message}
        </p>
      )}
    </div>
  )
}
