"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import {
  addDays,
  addMonths,
  formatLongDay,
  formatMonth,
  monthOf,
  monthSpan,
  monthWeeks,
  weekdayOf,
} from "../utils/calendar"

const WEEKDAYS = [
  ["Su", "Sunday"],
  ["Mo", "Monday"],
  ["Tu", "Tuesday"],
  ["We", "Wednesday"],
  ["Th", "Thursday"],
  ["Fr", "Friday"],
  ["Sa", "Saturday"],
] as const

// The same date in another month, or that month's last day when it is shorter.
function shiftMonth(day: string, months: number): string {
  const target = addMonths(monthOf(day), months)
  const candidate = `${target}-${day.slice(8)}`
  const last = monthSpan(target).to
  return candidate > last ? last : candidate
}

const KEY_STEPS: Record<string, (day: string) => string> = {
  ArrowLeft: (day) => addDays(day, -1),
  ArrowRight: (day) => addDays(day, 1),
  ArrowUp: (day) => addDays(day, -7),
  ArrowDown: (day) => addDays(day, 7),
  Home: (day) => addDays(day, -weekdayOf(day)),
  End: (day) => addDays(day, 6 - weekdayOf(day)),
  PageUp: (day) => shiftMonth(day, -1),
  PageDown: (day) => shiftMonth(day, 1),
}

interface RangeCalendarProps {
  /** The applied range, "" for an open end. */
  from: string
  to: string
  /** "YYYY-MM-DD" on the organization's calendar. */
  today: string
  /** Called once both ends are picked, earliest first. */
  onSelect: (range: { from: string; to: string }) => void
}

/**
 * Figma date filter "Specific date range": a Sunday-first month with arrows.
 * The first click starts a range and the second ends it; both ends are filled
 * squares and the days between are tinted. Arrow keys, Home/End and
 * PageUp/PageDown move between days; Enter or Space picks one.
 */
export function RangeCalendar({ from, to, today, onSelect }: RangeCalendarProps) {
  const [month, setMonth] = useState(monthOf(from || today))
  const [anchor, setAnchor] = useState<string | null>(null)
  const [focusDay, setFocusDay] = useState(from || today)
  const moveFocus = useRef(false)
  const gridRef = useRef<HTMLTableElement>(null)

  const weeks = monthWeeks(month)
  const shownDays = weeks.flat()
  // The roving tab stop: the focused day if it's on screen, else the 1st of the month.
  const tabStop = shownDays.includes(focusDay) ? focusDay : `${month}-01`

  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay}"]`)?.focus()
  }, [focusDay, month])

  const start = anchor ?? from
  const end = anchor ? "" : to

  function pick(day: string) {
    setFocusDay(day)
    if (!anchor) {
      setAnchor(day)
      return
    }
    setAnchor(null)
    onSelect(day < anchor ? { from: day, to: anchor } : { from: anchor, to: day })
  }

  function onKeyDown(event: React.KeyboardEvent, day: string) {
    const step = KEY_STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const next = step(day)
    if (!monthWeeks(month).flat().includes(next)) setMonth(monthOf(next))
    moveFocus.current = true
    setFocusDay(next)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeftIcon aria-hidden />
        </Button>
        <p aria-live="polite" className="text-body-sm font-medium">
          {formatMonth(month)}
        </p>
        <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRightIcon aria-hidden />
        </Button>
      </div>
      <table ref={gridRef} role="grid" aria-label={formatMonth(month)} className="w-full border-collapse">
        <thead>
          <tr>
            {WEEKDAYS.map(([short, long]) => (
              <th key={short} scope="col" aria-label={long} className="h-8 text-caption-md font-normal text-muted-foreground">
                {short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const isEnd = day === start || day === end
                const between = Boolean(start && end && day > start && day < end)
                return (
                  <td key={day} role="gridcell" aria-selected={isEnd || between} className="p-0.5 text-center">
                    <button
                      type="button"
                      data-day={day}
                      tabIndex={day === tabStop ? 0 : -1}
                      aria-label={formatLongDay(day)}
                      aria-current={day === today ? "date" : undefined}
                      onClick={() => pick(day)}
                      onKeyDown={(event) => onKeyDown(event, day)}
                      className={cn(
                        "size-9 rounded-lg text-body-sm transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                        monthOf(day) !== month && "text-muted-foreground",
                        day === today && "font-semibold",
                        between && "bg-selected text-brand hover:bg-selected",
                        isEnd && "bg-primary text-primary-foreground hover:bg-primary-hover"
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
    </div>
  )
}
