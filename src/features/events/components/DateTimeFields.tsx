"use client"

import { Input } from "@/components/ui/input"

export type DateTimeFieldsProps = {
  /** Prefix for the two inputs' ids and names, e.g. "event-starts_at". */
  id: string
  /** The group's visible label, e.g. "Event Start". */
  legend: string
  /** What the two boxes are called on their own: "Start" gives "Start date" and "Start time". */
  name: string
  /** "YYYY-MM-DDTHH:mm" on the organization's clock, or "" when empty. */
  value: string
  onChange: (value: string) => void
  required?: boolean
  disabled?: boolean
  hint?: string
  error?: string
}

/**
 * Figma "Event Start *": one label over a date box and a time box (40px) that
 * together hold one datetime-local style value.
 */
export function DateTimeFields({ id, legend, name, value, onChange, required, disabled, hint, error }: DateTimeFieldsProps) {
  const [date = "", time = ""] = value.split("T")
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined
  // Both blank means no value, so an optional pair can be cleared.
  const join = (nextDate: string, nextTime: string) => (nextDate || nextTime ? `${nextDate}T${nextTime}` : "")

  const box = (kind: "date" | "time", current: string, next: (text: string) => string, className: string) => (
    <Input
      id={`${id}-${kind}`}
      name={`${id}-${kind}`}
      type={kind}
      size="lg"
      aria-label={`${name} ${kind}`}
      value={current}
      disabled={disabled}
      aria-required={required || undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      className={className}
      onChange={(event) => onChange(next(event.target.value))}
    />
  )

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 flex gap-0.5 text-body-sm text-foreground">
        {legend}
        {required && (
          <span aria-hidden className="text-danger">
            *
          </span>
        )}
      </legend>
      <div className="flex flex-wrap gap-2.5">
        {box("date", date, (text) => join(text, time), "w-48")}
        {box("time", time, (text) => join(date, text), "w-32")}
      </div>
      {hint && (
        <p id={hintId} className="mt-1.5 text-caption-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-body-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
