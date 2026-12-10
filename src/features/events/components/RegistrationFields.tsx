"use client"

import { useId, useRef, useState } from "react"
import { FileIcon, FileTextIcon, UploadIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { formatFileSize } from "@/lib/format"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

import { prepareRegistrationUploadAction } from "../api/actions"
import type { EventRoleOption } from "../api/eventDetails"
import type { RegistrationUploadKind } from "../api/volunteerEventFiles"
import { REGISTRATION_FILE_ACCEPT, registrationFileProblem } from "../utils/registrationQuestions"

/** A file the volunteer attached while signing up: where it is stored, and how they named it. */
export interface UploadedFile {
  kind: RegistrationUploadKind
  path: string
  name: string
  size: number
}

const BUCKETS = { answer: "registration-files", waiver: "signed-waivers" } as const
const UPLOAD_FAILED = "Couldn't upload the file. Try again."

/**
 * Uploads a file for a sign-up: the server checks it and signs an upload to a
 * path it picks in the volunteer's own folder; the bytes then go straight to
 * storage, which holds them to the same limits.
 */
export async function uploadRegistrationFile(
  kind: RegistrationUploadKind,
  file: File
): Promise<{ ok: true; file: UploadedFile } | { ok: false; message: string }> {
  const problem = registrationFileProblem(file)
  if (problem) return { ok: false, message: problem }

  try {
    const slot = await prepareRegistrationUploadAction({ kind, type: file.type, size: file.size })
    if (!slot.ok) {
      const message = slot.error.type === "validation" ? Object.values(slot.error.fieldErrors).flat()[0] : null
      return { ok: false, message: message ?? UPLOAD_FAILED }
    }
    const { error } = await createBrowserSupabaseClient()
      .storage.from(slot.data.bucket)
      .uploadToSignedUrl(slot.data.path, slot.data.token, file, { contentType: file.type })
    if (error) return { ok: false, message: UPLOAD_FAILED }
    return { ok: true, file: { kind, path: slot.data.path, name: file.name, size: file.size } }
  } catch {
    return { ok: false, message: UPLOAD_FAILED }
  }
}

/** Removes an upload no sign-up will name. Best effort: a stray file in the volunteer's own folder harms nothing. */
export function discardRegistrationUpload(file: Pick<UploadedFile, "kind" | "path">) {
  void createBrowserSupabaseClient()
    .storage.from(BUCKETS[file.kind])
    .remove([file.path])
    .catch(() => {})
}

/** The attached file as a chip (icon, name, size) with a remove button, like the onboarding resume. */
function Attachment({ file, label, onRemove, disabled }: { file: UploadedFile; label: string; onRemove: () => void; disabled?: boolean }) {
  const type = /\.pdf$/i.test(file.path) ? "PDF" : "Image"
  return (
    <div className="flex w-61 max-w-full items-center gap-2.5 rounded-sm border border-border-default bg-background p-1.5">
      <div aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary">
        <FileTextIcon className="size-4 text-foreground" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col text-caption-sm">
        <span className="truncate font-medium text-foreground">{file.name}</span>
        <span className="text-muted-foreground">
          {type} · {formatFileSize(file.size)}
        </span>
      </div>
      <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove} disabled={disabled} aria-label={`Remove ${label}`}>
        <XIcon />
      </Button>
    </div>
  )
}

interface RegistrationFileFieldProps {
  kind: RegistrationUploadKind
  /** The question, or "Waiver". */
  label: string
  required: boolean
  /** Helper text under the label. */
  description?: string | null
  /** Shown beside the label, e.g. the waiver's Download link. */
  labelExtra?: React.ReactNode
  value: UploadedFile | null
  onChange: (file: UploadedFile | null) => void
  /** Told when an upload starts and ends, so the form can wait for it. */
  onBusyChange?: (busy: boolean) => void
  error?: string
  disabled?: boolean
}

/**
 * Figma step 2's file row ("Waiver * Download … Upload"): the label and helper
 * on the left, the Upload button (or the attached file) on the right. The file
 * is uploaded as soon as it is chosen; the sign-up then names its path.
 */
export function RegistrationFileField({
  kind,
  label,
  required,
  description,
  labelExtra,
  value,
  onChange,
  onBusyChange,
  error,
  disabled,
}: RegistrationFileFieldProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const labelId = `${id}-label`
  const descriptionId = description ? `${id}-description` : undefined
  const message = uploadError ?? error
  const errorId = message ? `${id}-error` : undefined
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined

  async function choose(file: File) {
    setUploadError(null)
    setUploading(true)
    onBusyChange?.(true)
    try {
      const result = await uploadRegistrationFile(kind, file)
      if (result.ok) {
        if (value) discardRegistrationUpload(value)
        onChange(result.file)
      } else {
        setUploadError(result.message)
      }
    } finally {
      setUploading(false)
      onBusyChange?.(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  function remove() {
    if (value) discardRegistrationUpload(value)
    onChange(null)
    setUploadError(null)
  }

  return (
    <div role="group" aria-labelledby={labelId} aria-describedby={describedBy} className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span id={labelId} className="flex items-center gap-0.5 text-body-sm font-medium">
              {label}
              {required ? (
                <span aria-hidden className="text-danger">
                  *
                </span>
              ) : (
                <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
              )}
              {required && <span className="sr-only"> (required)</span>}
            </span>
            {labelExtra}
          </div>
          {description && (
            <p id={descriptionId} className="text-body-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {value ? (
          <Attachment file={value} label={label} onRemove={remove} disabled={disabled || uploading} />
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={disabled || uploading}
            aria-label={uploading ? `Uploading ${label}` : `Upload ${label}`}
            aria-describedby={describedBy}
            aria-invalid={message ? true : undefined}
            onClick={() => inputRef.current?.click()}
          >
            <UploadIcon aria-hidden />
            {uploading ? "Uploading…" : "Upload"}
          </Button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={REGISTRATION_FILE_ACCEPT}
        // The Upload button is the control; this only opens the browser's file picker.
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid={`file-input-${label}`}
        disabled={disabled || uploading}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void choose(file)
        }}
      />
      {message && (
        <p id={errorId} role="alert" className="text-caption-md text-danger">
          {message}
        </p>
      )}
    </div>
  )
}

/** The waiver row: its Download link beside the label, then the upload of the signed copy. */
export function WaiverField({
  eventId,
  ...props
}: { eventId: string } & Omit<RegistrationFileFieldProps, "kind" | "label" | "required" | "labelExtra" | "description">) {
  return (
    <RegistrationFileField
      kind="waiver"
      label="Waiver"
      required
      description="Download and attach the signed waiver as a PDF or photo."
      labelExtra={
        // A Route Handler that redirects to a fresh short-lived link; the file downloads, the page stays.
        <a
          href={`/events/${eventId}/waiver`}
          download
          aria-label="Download the waiver"
          className="inline-flex items-center gap-1 rounded-sm text-caption-md text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <FileIcon aria-hidden className="size-3.5" />
          Download
        </a>
      }
      {...props}
    />
  )
}

/** "3 spots left", "No limit", or why it can't be picked. */
function spotsText(role: EventRoleOption): string {
  if (role.spots === null) return "No spot limit"
  const left = Math.max(0, role.spots - role.taken)
  if (left === 0) return "This role is full"
  return `${left} ${left === 1 ? "spot" : "spots"} left`
}

export function isRoleFull(role: EventRoleOption): boolean {
  return role.spots !== null && role.taken >= role.spots
}

/**
 * The event's roles, one to pick (Figma draws none for volunteers; the create
 * form's "Roles" define them). Each says how many spots it has left; a full
 * role can't be picked.
 */
export function RolePicker({
  roles,
  value,
  onChange,
  error,
  disabled,
}: {
  roles: EventRoleOption[]
  value: string | null
  onChange: (roleId: string) => void
  error?: string
  disabled?: boolean
}) {
  const id = useId()
  const errorId = error ? `${id}-error` : undefined
  const allFull = roles.every(isRoleFull)

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={[`${id}-help`, errorId].filter(Boolean).join(" ")}>
      <legend className="flex items-center gap-0.5 text-body-sm font-medium">
        Role
        <span aria-hidden className="text-danger">
          *
        </span>
        <span className="sr-only"> (required)</span>
      </legend>
      <p id={`${id}-help`} className="text-body-sm text-muted-foreground">
        {allFull ? "Every role is full." : "Choose the role you'll take at this event."}
      </p>
      <RadioGroup
        value={value ?? ""}
        onValueChange={(next) => onChange(String(next))}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        className="flex flex-col gap-2"
      >
        {roles.map((role) => {
          const full = isRoleFull(role)
          return (
            <Label
              key={role.id}
              className={cn(
                "flex items-center gap-3 rounded-lg border border-border-default bg-background px-3 py-2.5 font-normal",
                full && "text-muted-foreground"
              )}
            >
              <RadioGroupItem value={role.id} disabled={disabled || full} />
              <span className="flex-1 font-medium">{role.name}</span>
              <span className={cn("text-caption-md", full ? "text-danger" : "text-muted-foreground")}>
                {spotsText(role)}
              </span>
            </Label>
          )
        })}
      </RadioGroup>
      {error && (
        <p id={errorId} role="alert" className="text-caption-md text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
