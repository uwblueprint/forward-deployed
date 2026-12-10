"use client"

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"

import {
  EVENT_QUESTION_TYPES,
  QUESTION_TYPES_WITH_OPTIONS,
  eventQuestionSchema,
  type EventQuestionType,
} from "../schemas/eventSchema"
import { newRowKey } from "./EventRolesField"

/** One question as the editor holds it. */
export type QuestionDraft = {
  key: string
  /** Set for a question that's already saved. */
  id?: string
  fieldName: string
  fieldType: EventQuestionType
  required: boolean
  /** Helper text; "" for none. */
  description: string
  options: string[]
}

/** Figma's names for the five designed types (`1284:71967`), then the older ones the organization can still use. */
export const QUESTION_TYPE_LABELS: Record<EventQuestionType, string> = {
  text: "Short Answer",
  textarea: "Long Answer",
  select: "Single-select",
  multiselect: "Multi-select",
  file: "File upload",
  number: "Number",
  date: "Date",
  checkbox: "Checkbox",
}

export type QuestionErrors = Partial<Record<"fieldName" | "description" | "options", string>>

/** Each question's problems, keyed by its row; empty when they can all be saved. Same rules as the server. */
export function questionErrors(questions: QuestionDraft[]): Record<string, QuestionErrors> {
  const errors: Record<string, QuestionErrors> = {}
  for (const question of questions) {
    const result = eventQuestionSchema.safeParse(questionInput(question))
    if (result.success) continue
    const found: QuestionErrors = {}
    for (const issue of result.error.issues) {
      const field = issue.path[0]
      if ((field === "fieldName" || field === "description" || field === "options") && !found[field]) {
        found[field] = issue.message
      }
    }
    // Anything else (a bad id) has nowhere to show here; the server reports it on save.
    if (Object.keys(found).length > 0) errors[question.key] = found
  }
  return errors
}

/** What the server takes for one question. */
export function questionInput(question: QuestionDraft) {
  return {
    ...(question.id ? { id: question.id } : {}),
    fieldName: question.fieldName,
    fieldType: question.fieldType,
    required: question.required,
    description: question.description,
    options: QUESTION_TYPES_WITH_OPTIONS.includes(question.fieldType) ? question.options : [],
  }
}

export function newQuestion(): QuestionDraft {
  return { key: newRowKey("question"), fieldName: "", fieldType: "text", required: false, description: "", options: [] }
}

function OptionsEditor({
  label,
  options,
  onChange,
  error,
  errorId,
}: {
  label: string
  options: string[]
  onChange: (options: string[]) => void
  error?: string
  errorId: string
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-body-sm text-foreground">Options</legend>
      {options.length > 0 && (
        <ol className="flex flex-col gap-2">
          {options.map((option, index) => (
            <li key={index} className="flex items-center gap-2">
              <Input
                aria-label={`${label} option ${index + 1}`}
                value={option}
                maxLength={200}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => onChange(options.map((item, at) => (at === index ? event.target.value : item)))}
                onKeyDown={(event) => {
                  // Enter adds the next option instead of saving the dialog.
                  if (event.key === "Enter") {
                    event.preventDefault()
                    onChange([...options, ""])
                  }
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove option ${index + 1}${option.trim() ? `, ${option.trim()}` : ""}`}
                onClick={() => onChange(options.filter((_, at) => at !== index))}
              >
                <XIcon />
              </Button>
            </li>
          ))}
        </ol>
      )}
      <div>
        <Button
          type="button"
          variant="ghost"
          disabled={options.length >= 100}
          onClick={() => onChange([...options, ""])}
        >
          <PlusIcon aria-hidden data-icon="inline-start" />
          Add option
        </Button>
      </div>
      {error && (
        <p id={errorId} className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}

export type EventQuestionsEditorProps = {
  questions: QuestionDraft[]
  onChange: (questions: QuestionDraft[]) => void
  errors?: Record<string, QuestionErrors>
}

/**
 * Figma "Registration" dialog's "Custom questions" (`1284:72069`, type menu
 * `1284:71967`): one card per question with its type, the question, a
 * "Required" switch and a red delete button, then "Add question". Added here:
 * helper text, options for the select types (the frame draws none), and
 * reordering, as the organization's questions have in Settings.
 */
export function EventQuestionsEditor({ questions, onChange, errors = {} }: EventQuestionsEditorProps) {
  const id = useId()

  function update(index: number, change: Partial<QuestionDraft>) {
    onChange(questions.map((question, at) => (at === index ? { ...question, ...change } : question)))
  }

  function move(index: number, offset: -1 | 1) {
    const next = [...questions]
    const [moved] = next.splice(index, 1)
    next.splice(index + offset, 0, moved)
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-3">
      {questions.length === 0 ? (
        <p className="text-body-sm text-muted-foreground">No questions for this event yet.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {questions.map((question, index) => {
            const label = `Question ${index + 1}`
            const rowId = `${id}-${question.key}`
            const rowErrors = errors[question.key] ?? {}
            const hasOptions = QUESTION_TYPES_WITH_OPTIONS.includes(question.fieldType)
            return (
              <li
                key={question.key}
                aria-label={label}
                className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <Select
                    value={question.fieldType}
                    items={QUESTION_TYPE_LABELS}
                    onValueChange={(fieldType) => update(index, { fieldType: fieldType as EventQuestionType })}
                  >
                    <SelectTrigger size="sm" aria-label={`${label} type`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EVENT_QUESTION_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {QUESTION_TYPE_LABELS[type]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move ${label.toLowerCase()} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move ${label.toLowerCase()} down`}
                      disabled={index === questions.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDownIcon />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Input
                    size="lg"
                    aria-label={label}
                    placeholder="Do you have any dietary requirements?"
                    value={question.fieldName}
                    maxLength={500}
                    aria-invalid={rowErrors.fieldName ? true : undefined}
                    aria-describedby={rowErrors.fieldName ? `${rowId}-name-error` : undefined}
                    onChange={(event) => update(index, { fieldName: event.target.value })}
                  />
                  {rowErrors.fieldName && (
                    <p id={`${rowId}-name-error`} className="text-body-sm text-danger">
                      {rowErrors.fieldName}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Input
                    aria-label={`${label} helper text`}
                    placeholder="Helper text (optional)"
                    value={question.description}
                    maxLength={500}
                    aria-invalid={rowErrors.description ? true : undefined}
                    aria-describedby={rowErrors.description ? `${rowId}-description-error` : undefined}
                    onChange={(event) => update(index, { description: event.target.value })}
                  />
                  {rowErrors.description && (
                    <p id={`${rowId}-description-error`} className="text-body-sm text-danger">
                      {rowErrors.description}
                    </p>
                  )}
                </div>

                {hasOptions && (
                  <OptionsEditor
                    label={label}
                    options={question.options}
                    onChange={(options) => update(index, { options })}
                    error={rowErrors.options}
                    errorId={`${rowId}-options-error`}
                  />
                )}
                {question.fieldType === "file" && (
                  <p className="text-caption-sm text-muted-foreground">
                    Volunteers attach a PDF or an image of 5 MB or less.
                  </p>
                )}

                <div className="flex items-center justify-between gap-2">
                  <Label className="font-normal">
                    Required
                    <Switch
                      checked={question.required}
                      onCheckedChange={(required) => update(index, { required })}
                    />
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${label.toLowerCase()}`}
                    className="bg-destructive-muted text-danger hover:bg-destructive-muted"
                    onClick={() => onChange(questions.filter((_, at) => at !== index))}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={questions.length >= 50}
          onClick={() => onChange([...questions, newQuestion()])}
        >
          <PlusIcon aria-hidden data-icon="inline-start" />
          Add question
        </Button>
      </div>
    </div>
  )
}
