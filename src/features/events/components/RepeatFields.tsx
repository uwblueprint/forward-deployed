"use client"

import { RepeatIcon } from "lucide-react"
import { useId } from "react"

import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { isCalendarDay } from "@/lib/calendar"
import { DISPLAY_TIME_ZONE } from "@/lib/format"

import {
  EVENT_REPEAT_FREQUENCIES,
  MAX_SERIES_EVENTS,
  type EventRepeat,
  type EventRepeatFrequency,
} from "../schemas/eventSchema"
import { REPEAT_LABELS, repeatProblem, seriesOccurrences, type SeriesDates } from "../utils/eventSeries"
import { formatLongDate } from "../utils/formatStaffEvent"

/** The Repeats controls as typed: the boxes' text, checked on save. */
export type RepeatDraft = {
  frequency: "none" | EventRepeatFrequency
  ends: "on" | "after"
  /** YYYY-MM-DD on the organization's clock. */
  untilDate: string
  count: string
}

export const NO_REPEAT: RepeatDraft = {
  frequency: "none",
  ends: "after",
  untilDate: "",
  count: "4",
}

/** What the server takes, or null for a one-off event. Call after repeatDraftError says it's fine. */
export function repeatInput(draft: RepeatDraft): EventRepeat | null {
  if (draft.frequency === "none") return null
  return draft.ends === "on"
    ? { frequency: draft.frequency, untilDate: draft.untilDate }
    : { frequency: draft.frequency, count: Number(draft.count) }
}

/** Why the repeat can't be saved, or null. `first` is the event's own dates when they are filled in. */
export function repeatDraftError(draft: RepeatDraft, first: SeriesDates | null): string | null {
  if (draft.frequency === "none") return null
  if (draft.ends === "on" && !isCalendarDay(draft.untilDate)) return "Enter the date the repeats end"
  if (draft.ends === "after") {
    const count = Number(draft.count)
    if (!/^\d+$/.test(draft.count.trim()) || count < 2 || count > MAX_SERIES_EVENTS) {
      return `Enter a number of events from 2 to ${MAX_SERIES_EVENTS}`
    }
  }
  const repeat = repeatInput(draft)
  return first && repeat ? repeatProblem(first, repeat) : null
}

const OPTIONS = ["none", ...EVENT_REPEAT_FREQUENCIES] as const

/**
 * Figma "Repeats" (`1284:73644`, menu open in `1284:71623`): beside Event
 * Start, "Does not repeat" or how often. "Custom" in the menu has no design
 * yet ("work on pop up for repeat"), so it is left out.
 */
export function RepeatSelect({
  value,
  onChange,
  disabled,
}: {
  value: RepeatDraft
  onChange: (value: RepeatDraft) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={`${id}-repeats`} className="text-body-sm font-normal">
        Repeats
      </Label>
      <Select
        value={value.frequency}
        items={REPEAT_LABELS}
        disabled={disabled}
        onValueChange={(frequency) =>
          onChange({
            ...value,
            frequency: frequency as RepeatDraft["frequency"],
          })
        }
      >
        <SelectTrigger id={`${id}-repeats`} size="lg" className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {OPTIONS.map((option) => (
            <SelectItem key={option} value={option}>
              {REPEAT_LABELS[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/**
 * When a repeating event stops: on a date, or after a number of events
 * (the first one included). Says how many events saving will create.
 */
export function RepeatEnds({
  value,
  onChange,
  first,
  minDate,
  error,
  disabled,
}: {
  value: RepeatDraft
  onChange: (value: RepeatDraft) => void
  /** The event's own dates, once they are filled in, for the summary. */
  first: SeriesDates | null
  /** The first event's day, "YYYY-MM-DD": the repeats can't end before it. */
  minDate?: string
  error?: string
  disabled?: boolean
}) {
  const id = useId()
  const errorId = `${id}-error`
  const summaryId = `${id}-summary`
  const repeat = repeatDraftError(value, first) ? null : repeatInput(value)
  const occurrences = repeat && first ? seriesOccurrences(first, repeat) : []
  const last = occurrences.at(-1)
  const describedBy = [error ? errorId : null, last ? summaryId : null].filter(Boolean).join(" ") || undefined

  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-body-sm text-foreground">Ends</legend>
        <RadioGroup
          value={value.ends}
          onValueChange={(ends) => onChange({ ...value, ends: ends as RepeatDraft["ends"] })}
          disabled={disabled}
          className="gap-3"
        >
          <div className="flex flex-wrap items-center gap-3">
            <Label className="w-14 font-normal">
              <RadioGroupItem value="on" />
              On
            </Label>
            <DatePicker
              label="Repeats end on"
              size="default"
              value={value.untilDate}
              min={minDate}
              timeZone={DISPLAY_TIME_ZONE}
              disabled={disabled || value.ends !== "on"}
              aria-invalid={error && value.ends === "on" ? true : undefined}
              aria-describedby={describedBy}
              className="w-48"
              onChange={(untilDate) => onChange({ ...value, untilDate })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Label className="w-14 font-normal">
              <RadioGroupItem value="after" />
              After
            </Label>
            <Input
              aria-label="Number of events"
              inputMode="numeric"
              value={value.count}
              disabled={disabled || value.ends !== "after"}
              aria-invalid={error && value.ends === "after" ? true : undefined}
              aria-describedby={describedBy}
              className="w-20"
              onChange={(event) => onChange({ ...value, count: event.target.value })}
            />
            <span className="text-body-sm text-muted-foreground">events, up to {MAX_SERIES_EVENTS}</span>
          </div>
        </RadioGroup>
        {last && (
          <p id={summaryId} className="flex items-center gap-1.5 text-caption-sm text-muted-foreground">
            <RepeatIcon aria-hidden className="size-3.5" />
            Creates {occurrences.length} events, the last on {formatLongDate(last.starts_at)}. Each date gets its own
            sign-ups.
          </p>
        )}
        {error && (
          <p id={errorId} className="text-body-sm text-danger">
            {error}
          </p>
        )}
      </fieldset>
    </div>
  )
}
