"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { CustomField } from "@/lib/customFieldAnswers"
import type { Json } from "@/lib/supabase/database.types"

/** Raw input state, keyed by custom_fields.id. Numbers stay strings until submit. */
export type QuestionValues = Record<string, string | boolean | string[]>

function optionStrings(options: Json): string[] {
  return Array.isArray(options) ? options.filter((option): option is string => typeof option === "string") : []
}

/**
 * The answers payload validateCustomFieldAnswers expects: keyed by
 * custom_fields.id, blanks left out, numbers as numbers. A number that
 * doesn't parse stays a string so validation reports it.
 */
export function toCustomFieldAnswers(questions: CustomField[], values: QuestionValues): Record<string, unknown> {
  const answers: Record<string, unknown> = {}
  for (const question of questions) {
    const value = values[question.id]
    if (value === undefined || value === "") continue
    if (question.field_type === "number" && typeof value === "string") {
      const parsed = Number(value)
      answers[question.id] = Number.isFinite(parsed) ? parsed : value
    } else {
      answers[question.id] = value
    }
  }
  return answers
}

interface CustomFieldQuestionsProps {
  questions: CustomField[]
  values: QuestionValues
  errors: Record<string, string[]>
  disabled?: boolean
  onChange: (id: string, value: string | boolean | string[]) => void
  /** Placeholder for long-answer questions. */
  textareaPlaceholder?: string
  /**
   * The "*" and "(optional)" markers after each question. Screens drawn without
   * them (onboarding 1182:2168) turn them off; required questions still say so
   * to assistive technology through aria-required.
   */
  showRequiredMarkers?: boolean
  /** Extra classes for the list (e.g. its spacing). */
  className?: string
  /** Extra classes for each text, long-answer and select control. */
  controlClassName?: string
}

/** An organization's custom questions (for an application or a registration), rendered by type. */
export function CustomFieldQuestions({
  questions,
  values,
  errors,
  disabled,
  onChange,
  textareaPlaceholder = "Type your answer here",
  showRequiredMarkers = true,
  className,
  controlClassName,
}: CustomFieldQuestionsProps) {
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      {questions.map((question) => {
        const id = `question-${question.id}`
        const error = errors[question.id]?.[0]
        const errorId = error ? `${id}-error` : undefined
        // The organisation's helper line under a question, e.g. "This will not affect your application."
        const description = question.description?.trim() || null
        const descriptionId = description ? `${id}-description` : undefined
        const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined
        const helper = description ? (
          <p id={descriptionId} className="text-body-sm text-muted-foreground">
            {description}
          </p>
        ) : null
        const label = (
          <>
            {question.field_name}
            {showRequiredMarkers &&
              (question.required ? (
                <span aria-hidden className="text-danger">
                  *
                </span>
              ) : (
                <span className="font-normal text-muted-foreground">(optional)</span>
              ))}
          </>
        )
        const common = {
          id,
          disabled,
          // Not the native `required` attribute: that triggers the browser's
          // own constraint validation, which silently blocks a submit click
          // (and its event) before our own validation and FieldError ever
          // run. `validateCustomFieldAnswers` is the single source of truth
          // for whether a question is actually required.
          "aria-required": question.required,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": describedBy,
        }
        const text = typeof values[question.id] === "string" ? (values[question.id] as string) : ""

        let control: React.ReactNode
        switch (question.field_type) {
          case "textarea":
            control = (
              <Textarea
                {...common}
                placeholder={textareaPlaceholder}
                className={controlClassName}
                value={text}
                onChange={(e) => onChange(question.id, e.target.value)}
              />
            )
            break
          case "number":
          case "date":
          case "text":
            control = (
              <Input
                {...common}
                type={question.field_type}
                className={controlClassName}
                value={text}
                onChange={(e) => onChange(question.id, e.target.value)}
              />
            )
            break
          case "checkbox":
            return (
              <div key={question.id} className="flex flex-col gap-1.5">
                <Label className="font-normal">
                  <Checkbox
                    {...common}
                    checked={values[question.id] === true}
                    onCheckedChange={(checked) => onChange(question.id, checked)}
                  />
                  {label}
                </Label>
                {helper}
                <FieldError id={errorId} message={error} />
              </div>
            )
          case "select":
            control = (
              <Select value={text || null} onValueChange={(value) => onChange(question.id, value ? String(value) : "")}>
                <SelectTrigger {...common} className={cn("w-full", controlClassName)}>
                  <SelectValue placeholder="Choose an option" />
                </SelectTrigger>
                <SelectContent>
                  {optionStrings(question.options).map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
            break
          case "multiselect": {
            const chosen = Array.isArray(values[question.id]) ? (values[question.id] as string[]) : []
            return (
              <fieldset key={question.id} className="flex flex-col gap-2" aria-describedby={describedBy}>
                <legend className="mb-2 flex items-center gap-2 text-body-sm font-medium">{label}</legend>
                {optionStrings(question.options).map((option) => (
                  <Label key={option} className="font-normal">
                    <Checkbox
                      disabled={disabled}
                      checked={chosen.includes(option)}
                      onCheckedChange={(checked) =>
                        onChange(
                          question.id,
                          checked ? [...chosen, option] : chosen.filter((item) => item !== option)
                        )
                      }
                    />
                    {option}
                  </Label>
                ))}
                {helper}
                <FieldError id={errorId} message={error} />
              </fieldset>
            )
          }
          default:
            return null
        }

        return (
          <div key={question.id} className="flex flex-col gap-1.5">
            <Label htmlFor={id} className={question.required ? "gap-0.5" : undefined}>
              {label}
            </Label>
            {control}
            {helper}
            <FieldError id={errorId} message={error} />
          </div>
        )
      })}
    </div>
  )
}

function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="text-caption-md text-danger">
      {message}
    </p>
  )
}
