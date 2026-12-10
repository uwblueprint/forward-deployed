"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "@/lib/utils"

// Figma "switch": 44x24 track, fully rounded, 20px thumb inset 2px; on is icon/success
// green. The Figma switch is unthemed (stock slate/200 off track, white thumb), so off
// uses border/default, the colour our themed controls use for a control's boundary, and
// the thumb is bg/primary. That also keeps off distinct from disabled (bg/disabled).
// Focus follows the checkbox (Figma draws none).
// Label it by wrapping: <Label><Switch /> Email me updates</Label>.
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-border-default p-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background aria-invalid:ring-1 aria-invalid:ring-danger aria-invalid:ring-offset-1 aria-invalid:ring-offset-background data-checked:bg-success-icon data-disabled:cursor-not-allowed data-disabled:bg-disabled",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-5 rounded-full bg-background transition-transform data-checked:translate-x-5"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
