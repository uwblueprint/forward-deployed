"use client"

import { useId, useRef } from "react"
import { Trash2Icon, UploadIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"

import { AVATAR_TYPES, avatarFileProblem } from "../schemas/volunteerSettingsSchema"

export interface AvatarUploadProps {
  /** Whose avatar: the initials show when there is no photo. */
  name: string
  /** The photo to show: the saved one, or the one chosen and not yet saved. */
  src: string | null
  /** A checked image (type and size) the volunteer picked. Saved with "Save changes". */
  onSelect: (file: File) => void
  /** Takes the photo away. Saved with "Save changes". */
  onRemove: () => void
  /** Why the picked image can't be used, or why saving it failed. */
  error?: string | null
  onError?: (message: string | null) => void
  disabled?: boolean
}

/**
 * Figma Settings "Avatar" row: the round photo and an "Upload" button (with
 * "Remove" once there is a photo). Picking an image only previews it; the
 * form's "Save changes" uploads it.
 */
export function AvatarUpload({ name, src, onSelect, onRemove, error, onError, disabled }: AvatarUploadProps) {
  const input = useRef<HTMLInputElement>(null)
  const helpId = useId()
  const errorId = useId()

  function choose(file: File | undefined) {
    if (!file) return
    const problem = avatarFileProblem(file)
    onError?.(problem)
    if (!problem) onSelect(file)
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center justify-end gap-4">
        <InitialsAvatar name={name} src={src} size="lg" className="size-16 text-header-sm" />
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-describedby={error ? `${helpId} ${errorId}` : helpId}
          onClick={() => input.current?.click()}
        >
          Upload
          <UploadIcon aria-hidden data-icon="inline-end" />
        </Button>
        {src && (
          <Button type="button" variant="ghost" disabled={disabled} onClick={onRemove}>
            <Trash2Icon aria-hidden data-icon="inline-start" />
            Remove
          </Button>
        )}
        <input
          ref={input}
          type="file"
          accept={AVATAR_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          data-testid="avatar-input"
          onChange={(event) => {
            choose(event.target.files?.[0])
            // The same file can be picked again after a remove.
            event.target.value = ""
          }}
        />
      </div>
      <p id={helpId} className="text-caption-md text-muted-foreground">
        A JPG, PNG or WebP image of 2 MB or less.
      </p>
      {error && (
        <p id={errorId} role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
