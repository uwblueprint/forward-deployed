"use client"

import { ImageIcon, Trash2Icon, UploadIcon } from "lucide-react"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import { publicFileUrl } from "@/lib/storage"

import { HiddenFileInput, useSingleFileField } from "./eventFileField"

export type EventCoverFieldProps = {
  /** The cover's storage path in event-covers, or null for none. */
  value: string | null
  /** The cover the saved event has, which stays in Storage until the form is saved. */
  savedValue: string | null
  onChange: (path: string | null) => void
  onUploadingChange?: (uploading: boolean) => void
  disabled?: boolean
  error?: string
}

/**
 * Figma create form image slot (`1284:73644`): a square tile with a
 * centred "Upload" button, or the chosen cover with Replace and Remove.
 * The file goes to Storage as soon as it is picked, so it previews from its
 * real address; the event points at it once the form is saved. An upload
 * replaced or removed before saving is deleted again.
 */
export function EventCoverField({
  value,
  savedValue,
  onChange,
  onUploadingChange,
  disabled,
  error,
}: EventCoverFieldProps) {
  const id = useId()
  const { inputRef, uploading, uploadError, pick, upload, remove } = useSingleFileField("cover", { value, savedValue, onChange, onUploadingChange })
  const src = publicFileUrl("event-covers", value)
  const message = uploadError ?? error
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hintId, message ? errorId : null].filter(Boolean).join(" ")

  const busy = disabled || uploading

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex aspect-square w-full max-w-78.5 items-center justify-center overflow-hidden rounded-sm border border-border bg-muted shadow-slightly-elevated">
        {src ? (
          // A plain <img>: storage URLs aren't in next/image's allowed hosts.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Event cover" className="size-full object-cover" />
        ) : (
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <ImageIcon aria-hidden className="size-8" />
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={busy}
              aria-describedby={describedBy}
              onClick={pick}
            >
              {uploading ? "Uploading…" : "Upload"}
              <UploadIcon aria-hidden data-icon="inline-end" />
            </Button>
          </div>
        )}
      </div>

      {src && (
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            aria-describedby={describedBy}
            onClick={pick}
          >
            <UploadIcon aria-hidden data-icon="inline-start" />
            {uploading ? "Uploading…" : "Replace cover"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={remove}
          >
            <Trash2Icon aria-hidden data-icon="inline-start" />
            Remove cover
          </Button>
        </div>
      )}

      <p id={hintId} className="text-center text-caption-sm text-muted-foreground">
        Cover image: JPEG, PNG or WebP, up to 5 MB.
      </p>
      {message && (
        <p id={errorId} role="alert" className="text-center text-body-sm text-danger">
          {message}
        </p>
      )}

      <HiddenFileInput
        inputRef={inputRef}
        kind="cover"
        label="Cover image file"
        disabled={busy}
        onFiles={([file]) => void upload(file)}
      />
    </div>
  )
}
