import { ArrowUpRightIcon, MapPinIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

function mapsHref(location: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`
}

export type LocationPillProps = {
  /** Null when the place isn't set yet. */
  location: string | null
  className?: string
}

/** An event's place on a grey bar with a button that opens it in a map (Figma event cards and rows). */
export function LocationPill({ location, className }: LocationPillProps) {
  return (
    <div
      data-slot="location-pill"
      className={cn(
        "flex min-h-9 min-w-0 items-center gap-2 rounded-md bg-muted py-1 pr-1 pl-2 text-caption-md",
        className
      )}
    >
      <MapPinIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      {location ? (
        <>
          <span className="min-w-0 flex-1 truncate">{location}</span>
          <a
            href={mapsHref(location)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${location} in Google Maps (opens in a new tab)`}
            // Above a stretched card link, where the card has one.
            className={buttonVariants({ variant: "outline", size: "icon-sm", className: "relative z-10" })}
          >
            <ArrowUpRightIcon aria-hidden />
          </a>
        </>
      ) : (
        <span className="min-w-0 flex-1 truncate text-muted-foreground">Location to be announced</span>
      )}
    </div>
  )
}
