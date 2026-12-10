"use client"

import { ArrowUpRightIcon, FileTextIcon, Trash2Icon, UploadIcon } from "lucide-react"
import { useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatFileSize } from "@/lib/format"

import { EVENT_FILE_RULES } from "../schemas/eventFiles"
import { eventDocumentHref } from "../utils/staffEventLinks"
import { discardUpload, uploadEventFile } from "./eventFileUpload"
import { newRowKey } from "./EventRolesField"

/** One attached document in the form: a saved one (`id`) or a new upload (`path`). */
export type DocumentDraft = {
  key: string
  id?: string
  path?: string
  title: string
  /** Bytes, when known. */
  size: number | null
  /** The stored file's extension: "pdf", "docx". */
  extension: string | null
}

const MAX_DOCUMENTS = 20

function typeLabel(extension: string | null): string {
  if (extension === "pdf") return "PDF"
  if (extension === "doc" || extension === "docx") return "Word"
  if (extension === "jpg" || extension === "jpeg" || extension === "png" || extension === "webp") return "Image"
  return "File"
}

/** The file's name without its extension, as a starting title. */
function titleFrom(fileName: string): string {
  return (fileName.replace(/\.[^.]+$/, "").trim() || fileName).slice(0, 200)
}

/** Why each document can't be saved, keyed by its row. */
export function documentErrors(documents: DocumentDraft[]): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const document of documents) {
    if (!document.title.trim()) errors[document.key] = "Enter the document's title"
  }
  return errors
}

/** What the server takes: saved documents by id, new ones by their upload path. */
export function documentsInput(documents: DocumentDraft[]) {
  return documents.map((document) =>
    document.id ? { id: document.id, title: document.title.trim() } : { path: document.path, title: document.title.trim() }
  )
}

export type EventDocumentsFieldProps = {
  /** The saved event, so its documents can be opened; absent while creating. */
  eventId?: string
  documents: DocumentDraft[]
  onChange: (documents: DocumentDraft[]) => void
  onUploadingChange?: (uploading: boolean) => void
  errors?: Record<string, string>
  /** A message about the documents as a whole, e.g. from the server. */
  error?: string
  disabled?: boolean
}

/**
 * Figma "Attach Documents" (`1284:73644`): a secondary button with an upload
 * icon under Roles. Each file uploads when picked and lists with a title
 * staff can change, its type and size. Volunteers who can see the event can
 * open them.
 */
export function EventDocumentsField({
  eventId,
  documents,
  onChange,
  onUploadingChange,
  errors = {},
  error,
  disabled,
}: EventDocumentsFieldProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const message = uploadError ?? error
  const hintId = `${id}-hint`

  async function upload(files: File[]) {
    setUploadError(null)
    setUploading(true)
    onUploadingChange?.(true)
    const room = MAX_DOCUMENTS - documents.length
    const added: DocumentDraft[] = []
    let problem: string | null = files.length > room ? `Attach up to ${MAX_DOCUMENTS} documents.` : null
    for (const file of files.slice(0, Math.max(0, room))) {
      const result = await uploadEventFile("document", file)
      if (!result.ok) {
        problem = `${file.name}: ${result.message}`
        continue
      }
      added.push({
        key: newRowKey("document"),
        path: result.path,
        title: titleFrom(file.name),
        size: file.size,
        extension: /\.([a-z0-9]+)$/i.exec(result.path)?.[1]?.toLowerCase() ?? null,
      })
    }
    setUploading(false)
    onUploadingChange?.(false)
    if (inputRef.current) inputRef.current.value = ""
    setUploadError(problem)
    if (added.length > 0) onChange([...documents, ...added])
  }

  function remove(index: number) {
    const document = documents[index]
    // A saved document is removed from Storage when the form is saved.
    if (!document.id && document.path) discardUpload("document", document.path)
    onChange(documents.filter((_, at) => at !== index))
  }

  return (
    <div className="flex flex-col gap-2">
      {documents.length > 0 && (
        <ul aria-label="Attached documents" className="flex flex-col gap-2">
          {documents.map((document, index) => {
            const rowError = errors[document.key]
            const errorId = `${id}-${document.key}-error`
            const detail = [typeLabel(document.extension), document.size ? formatFileSize(document.size) : null]
              .filter(Boolean)
              .join(" · ")
            return (
              <li key={document.key} className="flex flex-col gap-1">
                <div className="flex items-center gap-2.5 rounded-xl border border-border-default bg-background p-2">
                  <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <FileTextIcon className="size-4" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Input
                      aria-label={`Document ${index + 1} title`}
                      value={document.title}
                      maxLength={200}
                      disabled={disabled}
                      aria-invalid={rowError ? true : undefined}
                      aria-describedby={rowError ? errorId : undefined}
                      onChange={(event) =>
                        onChange(
                          documents.map((item, at) => (at === index ? { ...item, title: event.target.value } : item))
                        )
                      }
                    />
                    <span className="text-caption-sm text-muted-foreground">{detail}</span>
                  </div>
                  {eventId && document.id && (
                    <a
                      href={eventDocumentHref(eventId, document.id)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${document.title || `document ${index + 1}`} (opens in a new tab)`}
                      className="flex size-8 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <ArrowUpRightIcon aria-hidden className="size-4" />
                    </a>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${document.title.trim() || `document ${index + 1}`}`}
                    disabled={disabled}
                    className="text-danger"
                    onClick={() => remove(index)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
                {rowError && (
                  <p id={errorId} className="text-body-sm text-danger">
                    {rowError}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={disabled || uploading || documents.length >= MAX_DOCUMENTS}
          aria-describedby={hintId}
          onClick={() => inputRef.current?.click()}
        >
          <UploadIcon aria-hidden data-icon="inline-start" />
          {uploading ? "Uploading…" : "Attach Documents"}
        </Button>
        <p id={hintId} className="text-caption-sm text-muted-foreground">
          PDF, image or Word file, up to 10 MB each.
        </p>
      </div>
      {message && (
        <p role="alert" className="text-body-sm text-danger">
          {message}
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={EVENT_FILE_RULES.document.accept}
        aria-label="Document files"
        tabIndex={-1}
        className="sr-only"
        disabled={disabled || uploading}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          if (files.length > 0) void upload(files)
        }}
      />
    </div>
  )
}
