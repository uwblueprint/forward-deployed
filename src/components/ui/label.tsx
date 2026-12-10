"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

// Figma "input" label: 14/24 regular, text/primary. A label next to or around a disabled
// control turns text/disabled (no opacity), matching the field's disabled state.
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-body-sm font-normal text-foreground select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:text-disabled-foreground peer-disabled:cursor-not-allowed peer-disabled:text-disabled-foreground peer-data-disabled:cursor-not-allowed peer-data-disabled:text-disabled-foreground has-disabled:cursor-not-allowed has-disabled:text-disabled-foreground has-data-disabled:cursor-not-allowed has-data-disabled:text-disabled-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Label }
