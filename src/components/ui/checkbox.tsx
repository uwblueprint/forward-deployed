"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { cn } from "@/lib/utils"
import { CheckIcon } from "lucide-react"

// Figma "checkbox": 14px box, radius 4, bg/secondary fill with a border/default edge;
// checked (and the "all select" indeterminate state) is a brand-blue box with a 10px
// check or an 8x2 bar. Figma draws no focus, invalid or disabled state: focus is a 2px
// focus-colour ring set 1px off the box so it still shows on the blue checked box,
// invalid adds a danger ring, disabled uses the grey disabled tokens.
function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-3.5 shrink-0 items-center justify-center rounded-lg border border-border-default bg-secondary text-inverse-foreground transition-colors outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger data-checked:border-primary data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary data-disabled:cursor-not-allowed data-disabled:border-disabled data-disabled:bg-disabled data-disabled:text-on-disabled",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="group/checkbox-indicator grid place-content-center text-current transition-none"
      >
        <CheckIcon
          aria-hidden
          className="size-2.5 stroke-2 group-data-indeterminate/checkbox-indicator:hidden"
        />
        <span
          aria-hidden
          className="hidden h-0.5 w-2 rounded-[1px] bg-current group-data-indeterminate/checkbox-indicator:block"
        />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
