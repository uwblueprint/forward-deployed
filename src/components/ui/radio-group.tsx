"use client"

import { Radio as RadioPrimitive } from "@base-ui/react/radio"
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group"
import { cn } from "@/lib/utils"

// Name the group with aria-labelledby (or a <fieldset>/<legend> around it) and each
// option by wrapping it: <Label><RadioGroupItem value="a" /> Option A</Label>.
function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      className={cn("grid gap-2", className)}
      {...props}
    />
  )
}

// Figma "radio button": a 16px circle; selected adds an 8px dot. Figma's radio is
// unthemed (stock slate edge, black dot), so it takes the checkbox's themed colours:
// bg/secondary fill, border/default edge, brand blue when selected. Focus and
// disabled match the checkbox.
function RadioGroupItem({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-group-item"
      className={cn(
        "peer relative flex size-4 shrink-0 items-center justify-center rounded-full border border-border-default bg-secondary transition-colors outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger data-checked:border-primary data-disabled:cursor-not-allowed data-disabled:border-disabled data-disabled:bg-disabled",
        className
      )}
      {...props}
    >
      <RadioPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="size-2 rounded-full bg-primary data-disabled:bg-on-disabled"
      />
    </RadioPrimitive.Root>
  )
}

export { RadioGroup, RadioGroupItem }
