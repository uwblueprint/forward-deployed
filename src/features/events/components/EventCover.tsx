import type { Event } from "@/lib/adapters/types"
import { publicFileUrl } from "@/lib/storage"
import { cn } from "@/lib/utils"

import { EventThumbnail } from "./EventThumbnail"

/**
 * The event's cover image (public bucket event-covers), or the neutral tile
 * when it has none. Decorative: the event's name sits beside it.
 */
export function EventCover({ event, className }: { event: Pick<Event, "cover_image_path">; className?: string }) {
  const src = publicFileUrl("event-covers", event.cover_image_path)
  if (!src) return <EventThumbnail className={className} />
  return (
    // A plain <img>: storage URLs aren't in next/image's allowed hosts.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" data-slot="event-cover" className={cn("size-24 shrink-0 rounded-lg object-cover", className)} />
  )
}
