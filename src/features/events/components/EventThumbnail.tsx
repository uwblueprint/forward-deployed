import { CalendarDaysIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * The Figma cover-image slot: the event's cover when it has one (`src`, a
 * public URL), otherwise a neutral tile. Decorative either way: the title
 * always sits beside it.
 */
export function EventThumbnail({ className, src }: { className?: string; src?: string | null }) {
  if (src) {
    return (
      // A plain <img>: storage URLs aren't in next/image's allowed hosts.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        data-slot="event-thumbnail"
        className={cn("size-24 shrink-0 rounded-lg bg-muted object-cover", className)}
      />
    )
  }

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
