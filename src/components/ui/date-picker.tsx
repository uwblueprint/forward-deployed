"use client"

import * as React from "react"
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { inputVariants } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

// Days are "YYYY-MM-DD" and months "YYYY-MM": wall-calendar values with no zone. The
// maths and formats run in UTC so a day never shifts with the browser's offset.
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const DAY_MS = 24 * 60 * 60 * 1000

const utc = (day: string) => new Date(`${day}T00:00:00Z`)
const monthOf = (day: string) => day.slice(0, 7)
const weekdayOf = (day: string) => utc(day).getUTCDay()

function isDay(value: string): boolean {
  return DAY.test(value) && utc(value).toISOString().slice(0, 10) === value
}

function addDays(day: string, days: number): string {
  return new Date(utc(day).getTime() + days * DAY_MS).toISOString().slice(0, 10)
}

function addMonths(month: string, months: number): string {
  const [year, index] = month.split("-").map(Number)
  return new Date(Date.UTC(year, index - 1 + months, 1)).toISOString().slice(0, 7)
}

function lastDayOf(month: string): string {
  return addDays(`${addMonths(month, 1)}-01`, -1)
}

// The same date in another month, or that month's last day when it is shorter.
function shiftMonth(day: string, months: number): string {
  const target = addMonths(monthOf(day), months)
  const candidate = `${target}-${day.slice(8)}`
  const last = lastDayOf(target)
  return candidate > last ? last : candidate
}

/** Whole weeks, Sunday to Saturday, covering the month (Figma Calendar: Sunday first). */
function monthWeeks(month: string): string[][] {
  const from = `${month}-01`
  const to = lastDayOf(month)
  let day = addDays(from, -weekdayOf(from))
  const weeks: string[][] = []
  while (day <= to) {
    const week: string[] = []
    for (let i = 0; i < 7; i++) {
      week.push(day)
      day = addDays(day, 1)
    }
    weeks.push(week)
  }
  return weeks
}

const shortFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
const longFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" })

/** "Nov 21, 2026", the Figma date field format. */
export function formatPickerDate(day: string): string {
  return shortFormat.format(utc(day))
}

/** Today's date on the calendar of `timeZone` (the browser's own when left out). */
function todayIn(timeZone?: string): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(
    new Date()
  )
}

const WEEKDAYS = [
  ["Su", "Sunday"],
  ["Mo", "Monday"],
  ["Tu", "Tuesday"],
  ["We", "Wednesday"],
  ["Th", "Thursday"],
  ["Fr", "Friday"],
  ["Sa", "Saturday"],
] as const

const KEY_STEPS: Record<string, (day: string, shift: boolean) => string> = {
  ArrowLeft: (day) => addDays(day, -1),
  ArrowRight: (day) => addDays(day, 1),
  ArrowUp: (day) => addDays(day, -7),
  ArrowDown: (day) => addDays(day, 7),
  Home: (day) => addDays(day, -weekdayOf(day)),
  End: (day) => addDays(day, 6 - weekdayOf(day)),
  // Shift moves a year, as in the WAI-ARIA date picker pattern.
  PageUp: (day, shift) => shiftMonth(day, shift ? -12 : -1),
  PageDown: (day, shift) => shiftMonth(day, shift ? 12 : 1),
}

export type DatePickerProps = {
  /** "YYYY-MM-DD", or "" for no date. */
  value: string
  onChange: (value: string) => void
  /** What the field is called ("Start date"). The button's accessible name starts with it, then the date. */
  label: string
  id?: string
  /** The earliest day that can be picked, "YYYY-MM-DD". */
  min?: string
  /** The latest day that can be picked, "YYYY-MM-DD". */
  max?: string
  /** Whose calendar "today" is on (an IANA zone); the browser's when left out. */
  timeZone?: string
  placeholder?: string
  disabled?: boolean
  size?: "lg" | "default"
  className?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

/**
 * Figma "Calendar" (`484:2536`, Selection=Single) behind a field-styled button
 * that shows the chosen day as "Nov 21, 2026". The month grid follows the
 * WAI-ARIA date picker dialog: one tab stop in the grid (the chosen day, else
 * today), arrow keys move by day and week, Home/End to the week's ends,
 * PageUp/PageDown by month (with Shift, by year), Enter or Space picks, and
 * Escape closes and returns focus to the button. Days outside min/max can't be
 * picked or reached from the keyboard.
 */
export function DatePicker({
  value,
  onChange,
  label,
  id,
  min,
  max,
  timeZone,
  placeholder = "Select date",
  disabled,
  size = "lg",
  className,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DatePickerProps) {
  const chosen = isDay(value) ? value : ""
  const [open, setOpen] = React.useState(false)
  const [today, setToday] = React.useState("")
  // Both are set again each time the calendar opens.
  const [month, setMonth] = React.useState(() => monthOf(chosen || "2000-01-01"))
  const [focusDay, setFocusDay] = React.useState(chosen)
  const moveFocus = React.useRef(false)
  const gridRef = React.useRef<HTMLTableElement>(null)
  const tabStopRef = React.useRef<HTMLButtonElement>(null)
  const titleId = React.useId()

  const outOfRange = (day: string) => Boolean((min && day < min) || (max && day > max))
  const clamp = (day: string) => (min && day < min ? min : max && day > max ? max : day)

  const weeks = monthWeeks(month)
  const shownDays = weeks.flat()
  // The roving tab stop: the focused day while it is on screen, else the first day that can be picked.
  const tabStop = shownDays.includes(focusDay)
    ? focusDay
    : (shownDays.find((day) => monthOf(day) === month && !outOfRange(day)) ?? `${month}-01`)

  React.useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay}"]`)?.focus()
  }, [focusDay, month])

  function onOpenChange(next: boolean) {
    if (next) {
      // Read the clock when the calendar opens, not while rendering.
      const now = todayIn(timeZone)
      const start = chosen || clamp(now)
      setToday(now)
      setMonth(monthOf(start))
      setFocusDay(start)
    }
    setOpen(next)
  }

  function pick(day: string) {
    if (outOfRange(day)) return
    onChange(day)
    setOpen(false)
  }

  function onKeyDown(event: React.KeyboardEvent, day: string) {
    const step = KEY_STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const next = clamp(step(day, event.shiftKey))
    // A day from the next month already in the last row stays put; PageUp/PageDown always turn the page.
    if (monthOf(next) !== month && (!shownDays.includes(next) || event.key.startsWith("Page"))) {
      setMonth(monthOf(next))
    }
    moveFocus.current = true
    setFocusDay(next)
  }

  const canGoBack = !min || addMonths(month, -1) >= monthOf(min)
  const canGoForward = !max || addMonths(month, 1) <= monthOf(max)

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        aria-label={chosen ? `${label}, ${formatPickerDate(chosen)}` : label}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        className={cn(
          inputVariants({ size }),
          "flex items-center justify-between gap-2 text-left data-popup-open:border-ring data-popup-open:ring-1 data-popup-open:ring-ring",
          className
        )}
      >
        <span className={cn("truncate", !chosen && "text-tertiary-foreground")}>
          {chosen ? formatPickerDate(chosen) : placeholder}
        </span>
        <CalendarIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={`Choose ${label.toLowerCase()}`}
        initialFocus={tabStopRef}
        className="w-auto shadow-elevated"
      >
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon"
            className="size-9"
            aria-label="Previous month"
            disabled={!canGoBack}
            onClick={() => setMonth(addMonths(month, -1))}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <p id={titleId} aria-live="polite" className="text-body-sm font-medium">
            {monthFormat.format(utc(`${month}-01`))}
          </p>
          <Button
            variant="ghost"
            size="icon"
            className="size-9"
            aria-label="Next month"
            disabled={!canGoForward}
            onClick={() => setMonth(addMonths(month, 1))}
          >
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>
        <table ref={gridRef} role="grid" aria-labelledby={titleId} className="border-separate border-spacing-x-0 border-spacing-y-1">
          <thead>
            <tr>
              {WEEKDAYS.map(([short, long]) => (
                <th
                  key={short}
                  scope="col"
                  aria-label={long}
                  className="h-6 w-9 p-0 text-caption-sm font-normal text-muted-foreground"
                >
                  {short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]}>
                {week.map((day) => {
                  const selected = day === chosen
                  const unavailable = outOfRange(day)
                  return (
                    <td key={day} role="gridcell" aria-selected={selected} className="p-0 text-center">
                      <button
                        ref={day === tabStop ? tabStopRef : undefined}
                        type="button"
                        data-day={day}
                        tabIndex={day === tabStop ? 0 : -1}
                        aria-label={longFormat.format(utc(day))}
                        aria-current={day === today ? "date" : undefined}
                        aria-disabled={unavailable || undefined}
                        onClick={() => pick(day)}
                        onKeyDown={(event) => onKeyDown(event, day)}
                        className={cn(
                          "size-9 rounded-lg text-body-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          monthOf(day) !== month && "text-muted-foreground",
                          day === today && "font-semibold",
                          unavailable
                            ? "cursor-not-allowed text-disabled-foreground"
                            : "hover:bg-accent",
                          selected && "bg-primary font-medium text-primary-foreground hover:bg-primary-hover"
                        )}
                      >
                        {Number(day.slice(8))}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </PopoverContent>
    </Popover>
  )
}
