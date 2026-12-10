"use client"

import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"

import { EVENT_TIME_ZONE } from "../utils/formatEvent"

export type DateTimeFieldsProps = {
  /** Prefix for the two boxes' ids, e.g. "event-starts_at". */
  id: string
  /** The group's visible label, e.g. "Event Start". */
  legend: string
  /** What the two boxes are called on their own: "Start" gives "Start date" and "Start time". */
  name: string
  /** "YYYY-MM-DDTHH:mm" on the organization's clock, or "" when empty. */
  value: string
  onChange: (value: string) => void
  /** The earliest day the calendar offers, "YYYY-MM-DD" (an end can't come before its start). */
  minDate?: string
  /** The latest day the calendar offers, "YYYY-MM-DD". */
  maxDate?: string
  required?: boolean
  disabled?: boolean
  hint?: string
  error?: string
}

/**
 * Figma "Event Start *": one label over a date box and a time box (40px) that
 * together hold one datetime-local style value. The date box opens a month
 * calendar (DatePicker); the time box is the browser's time input. An
 * optional pair has a Clear button, since the calendar has no empty day.
 */
export function DateTimeFields({
  id,
  legend,
  name,
  value,
  onChange,
  minDate,
  maxDate,
  required,
  disabled,
  hint,
  error,
}: DateTimeFieldsProps) {
  const [date = "", time = ""] = value.split("T")
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined
  // Both blank means no value, so an optional pair can be cleared.
  const join = (nextDate: string, nextTime: string) => (nextDate || nextTime ? `${nextDate}T${nextTime}` : "")

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 flex gap-0.5 text-body-sm text-foreground">
        {legend}
        {required && (
          <>
            <span aria-hidden className="text-danger">
              *
            </span>
            {/* The date box is a button, which can't carry aria-required, so the group says it. */}
            <span className="sr-only">(required)</span>
          </>
        )}
      </legend>
      <div className="flex flex-wrap items-center gap-2.5">
        <DatePicker
          id={`${id}-date`}
          label={`${name} date`}
          value={date}
          min={minDate}
          max={maxDate}
          timeZone={EVENT_TIME_ZONE}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="w-48"
          onChange={(nextDate) => onChange(join(nextDate, time))}
        />
        {/* Wide enough for "12:00 PM" next to the clock icon; narrower clips the AM/PM. */}
        <Input
          id={`${id}-time`}
          name={`${id}-time`}
          type="time"
          size="lg"
          aria-label={`${name} time`}
          value={time}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="w-36"
          onChange={(event) => onChange(join(date, event.target.value))}
        />
        {!required && value !== "" && (
          <Button
            type="button"
            variant="link"
            disabled={disabled}
            aria-label={`Clear ${legend.toLowerCase()}`}
            onClick={() => onChange("")}
          >
            Clear
          </Button>
        )}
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
