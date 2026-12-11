"use client"

import { useState } from "react"
import { CirclePlusIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import type { Event } from "@/lib/adapters/types"
import { formatLongDay } from "@/lib/calendar"

import { formatShortDay } from "../utils/calendar"
import { CalendarEventTile, type CalendarTileOptions } from "./CalendarEventTile"

/**
 * Figma "⊕ 2 more" in a calendar day, and the day popover it opens ("Nov 14",
 * a close button, every event that day).
 */
export function CalendarDayMore({
  day,
  events,
  hidden,
  past,
  options,
}: {
  day: string
  /** All of the day's events, the ones already shown included. */
  events: Event[]
  /** How many aren't shown in the cell. */
  hidden: number
  past: boolean
  options: CalendarTileOptions
}) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start font-normal text-muted-foreground"
            aria-label={`${hidden} more ${hidden === 1 ? "event" : "events"} on ${formatLongDay(day)}`}
          />
        }
      >
        <CirclePlusIcon aria-hidden data-icon="inline-start" />
        {hidden} more
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 gap-2 p-2">
        <div className="relative flex items-center justify-center py-1">
          <PopoverTitle className="text-header-sm">{formatShortDay(day)}</PopoverTitle>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute right-0"
            aria-label="Close"
            onClick={() => setOpen(false)}
          >
            <XIcon aria-hidden />
          </Button>
        </div>
        <ul aria-label={`Events on ${formatLongDay(day)}`} className="flex flex-col gap-1">
          {events.map((event) => (
            <li key={event.id}>
              <CalendarEventTile event={event} past={past} options={options} />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
