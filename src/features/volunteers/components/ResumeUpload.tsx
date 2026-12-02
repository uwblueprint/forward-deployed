"use client"

import { useRef, useState } from "react"
import { FileIcon, UploadIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

export interface ResumeUploadProps {
  /** The caller's own volunteer id - the resumes bucket's RLS policies key off this path segment. */
  volunteerId: string
  value: string | null
  onChange: (path: string | null) => void
  disabled?: boolean
  error?: string
}

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Always the same path per volunteer (not the original filename): a
 * re-upload replaces it via upsert instead of leaving the old file behind,
 * and nothing user-controlled (the original filename) ends up in a storage
 * path that RLS parses into folder segments.
 */
function resumePath(volunteerId: string): string {
  return `${volunteerId}/resume.pdf`
}

/** Resume attachment for the onboarding wizard's Questions step - upload first, then submit the resulting path. */
export function ResumeUpload({ volunteerId, value, onChange, disabled, error }: ResumeUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<{ name: string; size: number } | null>(null)

  async function handleFile(file: File) {
    if (file.type !== "application/pdf") {
      setUploadError("Attach a PDF file")
      return
    }

    setUploadError(null)
    setUploading(true)
    try {
      const supabase = createBrowserSupabaseClient()
      const path = resumePath(volunteerId)
      const { error: uploadErr } = await supabase.storage.from("resumes").upload(path, file, { upsert: true })
      if (uploadErr) {
        setUploadError("Couldn't upload your resume. Try again.")
        return
      }
      setSelectedFile({ name: file.name, size: file.size })
      onChange(path)
    } finally {
      setUploading(false)
    }
  }

  function remove() {
    onChange(null)
    setSelectedFile(null)
    if (inputRef.current) inputRef.current.value = ""
  }

  const message = error ?? uploadError ?? undefined
  const errorId = message ? "resume-error" : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="resume-upload">
        Resume
        <span aria-hidden className="text-destructive">
          *
        </span>
      </Label>
      <p className="text-sm text-muted-foreground">Attach your resume as a PDF.</p>

      {value ? (
        <div className="flex w-fit items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
          <FileIcon className="size-4 text-muted-foreground" />
          <span>{selectedFile?.name ?? "resume.pdf"}</span>
          <span className="text-muted-foreground">PDF{selectedFile ? ` · ${formatSize(selectedFile.size)}` : ""}</span>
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
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
    </div>
  )
}
