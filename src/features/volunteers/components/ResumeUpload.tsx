"use client"

import { useRef, useState, type ReactNode, type RefObject } from "react"
import { FileTextIcon, UploadIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { formatFileSize } from "@/lib/format"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

import { RESUME_MAX_BYTES, type ResumeFile } from "../schemas/volunteerSchema"
import { FieldError, Required } from "./formFields"

export interface ResumeUploadProps {
  /** The caller's own volunteer id - the resumes bucket's RLS policies key off this path segment. */
  volunteerId: string
  value: string | null
  /** The attached file's original name and size, when known (the stored file is renamed). */
  file?: ResumeFile | null
  onChange: (path: string | null, file: ResumeFile | null) => void
  disabled?: boolean
  error?: string
}

/**
 * A new name for every upload, never the original filename: a submitted
 * resume can't be overwritten (see the bucket's storage policies), so a
 * reapplication needs its own file, and nothing user-controlled ends up in a
 * storage path that RLS parses into folder segments.
 */
function resumePath(volunteerId: string): string {
  return `${volunteerId}/${crypto.randomUUID()}.pdf`
}

/**
 * Figma "attachment" (sm, horizontal, done; 1182:2838 and 1182:3592): a 243px
 * card with a grey icon tile, the file name, "PDF · 2.4 MB", and an "x" when
 * it can be removed. Without the original name (an older draft) it says
 * "Resume" rather than the generated storage name. The waiver row uses it too,
 * with its own fallback name, kind and remove label.
 */
export function ResumeAttachment({
  file,
  onRemove,
  disabled,
  fallbackName = "Resume",
  kind = "PDF",
  removeLabel = "Remove resume",
}: {
  file?: ResumeFile | null
  onRemove?: () => void
  disabled?: boolean
  fallbackName?: string
  kind?: string
  removeLabel?: string
}) {
  return (
    <div className="flex w-[243px] max-w-full items-center gap-2.5 rounded-sm border border-border-default bg-background p-1.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary">
        <FileTextIcon aria-hidden className="size-4 text-foreground" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col text-caption-sm leading-4">
        <span className="truncate font-medium text-foreground">{file?.name ?? fallbackName}</span>
        <span className="text-muted-foreground">
          {kind}
          {file ? ` · ${formatFileSize(file.size)}` : ""}
        </span>
      </div>
      {onRemove && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onRemove}
          disabled={disabled}
          aria-label={removeLabel}
        >
          <XIcon />
        </Button>
      )}
    </div>
  )
}

/**
 * A file row on the Questions step (the resume and the waiver): label and
 * helper on the left, the compact Upload button or the attached file on the
 * right, and what went wrong below. Ids start with `id` ("resume" gives
 * resume-upload, resume-description and resume-error).
 */
export function UploadRow({
  id,
  label,
  description,
  inputRef,
  accept,
  attachment,
  uploading,
  disabled,
  error,
  buttonLabel,
  onFile,
}: {
  id: string
  label: string
  description: ReactNode
  inputRef: RefObject<HTMLInputElement | null>
  accept: string
  /** The attached file, or null to offer Upload. */
  attachment: ReactNode
  uploading: boolean
  disabled?: boolean
  error?: string | null
  /** The Upload button's accessible name, when its text isn't enough. */
  buttonLabel?: string
  onFile: (file: File) => void
}) {
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [`${id}-description`, errorId].filter(Boolean).join(" ")

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex flex-col">
          <Label htmlFor={`${id}-upload`} className="gap-0.5">
            {label}
            <Required />
          </Label>
          <p id={`${id}-description`} className="text-body-sm text-muted-foreground">
            {description}
          </p>
        </div>

        {attachment ?? (
          <Button
            type="button"
            variant="outline"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            aria-label={buttonLabel}
            aria-describedby={describedBy}
          >
            <UploadIcon />
            {uploading ? "Uploading…" : "Upload"}
          </Button>
        )}
      </div>

      <input
        ref={inputRef}
        id={`${id}-upload`}
        type="file"
        accept={accept}
        className="sr-only"
        aria-describedby={describedBy}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onFile(file)
        }}
      />

      <FieldError id={errorId} message={error} />
    </div>
  )
}

/**
 * Resume attachment for the onboarding wizard's Questions step (1182:2168,
 * 1182:2352). Upload first, then submit the resulting path.
 */
export function ResumeUpload({ volunteerId, value, file: selectedFile, onChange, disabled, error }: ResumeUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  async function handleFile(file: File) {
    if (file.type !== "application/pdf") {
      setUploadError("Attach a PDF file")
      return
    }
    // The application refuses an empty file, so say so now rather than at submit.
    if (file.size === 0) {
      setUploadError("Attach a PDF that isn’t empty")
      return
    }
    // The bucket has the same limit; checking first shows the reason before any upload.
    if (file.size > RESUME_MAX_BYTES) {
      setUploadError("Attach a PDF of 5 MB or less")
      return
    }

    setUploadError(null)
    setUploading(true)
    try {
      const path = resumePath(volunteerId)
      const { error: uploadErr } = await createBrowserSupabaseClient().storage.from("resumes").upload(path, file)
      if (uploadErr) {
        setUploadError("Couldn't upload your resume. Try again.")
        return
      }
      onChange(path, { name: file.name, size: file.size })
    } finally {
      setUploading(false)
    }
  }

  function remove() {
    // Best-effort: an upload that's never submitted is only clutter.
    if (value) void createBrowserSupabaseClient().storage.from("resumes").remove([value])
    onChange(null, null)
    if (inputRef.current) inputRef.current.value = ""
  }

  return (
    <UploadRow
      id="resume"
      label="Resume"
      description="Attach your resume as a PDF."
      inputRef={inputRef}
      accept="application/pdf"
      attachment={value ? <ResumeAttachment file={selectedFile} onRemove={remove} disabled={disabled} /> : null}
      uploading={uploading}
      disabled={disabled}
      // What just went wrong with this file says more than the form's "attach a resume".
      error={uploadError ?? error}
      onFile={(file) => void handleFile(file)}
    />
  )
}
