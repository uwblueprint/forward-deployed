"use client"

import { useRef, useState } from "react"
import { FileIcon, UploadIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

import { formatFileSize, type ResumeFileInfo } from "../utils/onboardingDraft"

export interface ResumeUploadProps {
  /** The caller's own volunteer id - the resumes bucket's RLS policies key off this path segment. */
  volunteerId: string
  value: string | null
  /** The attached file's original name and size, when known (the stored file is renamed). */
  file?: ResumeFileInfo | null
  onChange: (path: string | null, file: ResumeFileInfo | null) => void
  disabled?: boolean
  error?: string
}

/** Matches the `resumes` bucket's own limit, so the reason is shown before the upload is tried. */
const MAX_BYTES = 5 * 1024 * 1024

/**
 * A new name for every upload, never the original filename: a submitted
 * resume can't be overwritten (see the bucket's storage policies), so a
 * reapplication needs its own file, and nothing user-controlled ends up in a
 * storage path that RLS parses into folder segments.
 */
function resumePath(volunteerId: string): string {
  return `${volunteerId}/${crypto.randomUUID()}.pdf`
}

/** Resume attachment for the onboarding wizard's Questions step - upload first, then submit the resulting path. */
export function ResumeUpload({ volunteerId, value, file: selectedFile, onChange, disabled, error }: ResumeUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  async function handleFile(file: File) {
    if (file.type !== "application/pdf") {
      setUploadError("Attach a PDF file")
      return
    }
    if (file.size > MAX_BYTES) {
      setUploadError("Attach a PDF of 5 MB or less")
      return
    }

    setUploadError(null)
    setUploading(true)
    try {
      const supabase = createBrowserSupabaseClient()
      const path = resumePath(volunteerId)
      const { error: uploadErr } = await supabase.storage.from("resumes").upload(path, file)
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

  // What just went wrong with this file says more than the form's "attach a resume".
  const message = uploadError ?? error ?? undefined
  const errorId = message ? "resume-error" : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="resume-upload">
        Resume
        <span aria-hidden className="text-danger">
          *
        </span>
      </Label>
      <p className="text-body-sm text-muted-foreground">Attach your resume as a PDF, 5 MB or less.</p>

      {value ? (
        <div className="flex w-fit items-center gap-2 rounded-md border border-border px-3 py-2 text-body-sm">
          <FileIcon className="size-4 text-muted-foreground" />
          <span>{selectedFile?.name ?? "resume.pdf"}</span>
          <span className="text-muted-foreground">PDF{selectedFile ? ` · ${formatFileSize(selectedFile.size)}` : ""}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={remove}
            disabled={disabled}
            aria-label="Remove resume"
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          aria-describedby={errorId}
        >
          <UploadIcon />
          {uploading ? "Uploading…" : "Upload"}
        </Button>
      )}

      <input
        ref={inputRef}
        id="resume-upload"
        type="file"
        accept="application/pdf"
        className="sr-only"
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
