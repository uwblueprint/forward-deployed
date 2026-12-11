"use client"

import { ArrowUpRightIcon, FileTextIcon } from "lucide-react"
import { useRef, useState } from "react"

import { EVENT_FILE_RULES, type EventFileKind } from "../schemas/eventFiles"
import { discardUpload, uploadEventFile } from "./eventFileUpload"

// What the event form's upload fields (cover, waiver, documents) share.

/** An upload field's state, and `track` to run an upload through it. */
export function useUploadField(onUploadingChange?: (uploading: boolean) => void) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  async function track<T>(upload: () => Promise<T>): Promise<T> {
    setUploadError(null)
    setUploading(true)
    onUploadingChange?.(true)
    const result = await upload()
    setUploading(false)
    onUploadingChange?.(false)
    if (inputRef.current) inputRef.current.value = ""
    return result
  }

  return { inputRef, uploading, uploadError, setUploadError, track, pick: () => inputRef.current?.click() }
}

type SingleFileOptions = {
  /** The file's storage path, or null for none. */
  value: string | null
  /** The saved event's file, which stays in Storage until the form is saved. */
  savedValue: string | null
  onChange: (path: string | null) => void
  onUploadingChange?: (uploading: boolean) => void
}

/** A field holding one file (cover, waiver). An upload replaced or removed before saving is deleted again. */
export function useSingleFileField(
  kind: EventFileKind,
  { value, savedValue, onChange, onUploadingChange }: SingleFileOptions
) {
  const field = useUploadField(onUploadingChange)

  function dropUnsaved() {
    if (value && value !== savedValue) discardUpload(kind, value)
  }

  async function upload(file: File) {
    const result = await field.track(() => uploadEventFile(kind, file))
    if (!result.ok) return field.setUploadError(result.message)
    dropUnsaved()
    onChange(result.path)
  }

  function remove() {
    field.setUploadError(null)
    dropUnsaved()
    onChange(null)
  }

  return { ...field, upload, remove }
}

/** The file picker behind a field's buttons. */
export function HiddenFileInput({
  inputRef,
  kind,
  label,
  multiple,
  disabled,
  onFiles,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  kind: EventFileKind
  label: string
  multiple?: boolean
  disabled?: boolean
  onFiles: (files: File[]) => void
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      multiple={multiple}
      accept={EVENT_FILE_RULES[kind].accept}
      aria-label={label}
      tabIndex={-1}
      className="sr-only"
      disabled={disabled}
      onChange={(event) => {
        const files = Array.from(event.target.files ?? [])
        if (files.length > 0) onFiles(files)
      }}
    />
  )
}

/** An attached file's row: a file icon, then `children` (its name and details, its buttons). */
export function FileTile({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border-default bg-background p-2">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
        <FileTextIcon className="size-4" />
      </span>
      {children}
    </div>
  )
}

/** Opens a saved file in a new tab, through its staff file link. */
export function OpenFileLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className="flex size-8 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <ArrowUpRightIcon aria-hidden className="size-4" />
    </a>
  )
}
