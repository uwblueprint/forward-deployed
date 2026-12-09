import { CalendarDaysIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/** The Figma cover-image slot. Events have no image yet, so it holds a neutral tile. */
export function EventThumbnail({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      data-slot="event-thumbnail"
      className={cn(
        "flex size-24 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground",
        className
      )}
    >
      <CalendarDaysIcon className="size-8" />
    </div>
  )
}
