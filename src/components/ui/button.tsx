import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Types, sizes and states follow the Figma "button" and "icon-button" sets: Large 40px,
// Base 32px, Small 24px; hover and pressed are named colour steps, disabled is grey.
// Figma names map as: Primary = default, Secondary = outline, Tertiary = tertiary,
// Error = destructive, Success = success, Link = link. The focus ring is ours (Figma
// draws no focus state for buttons). Each type sets its own border colour: classes from
// buttonVariants() on a <Link> are not merged, so a shared border-transparent would win.
const FILLED_DISABLED =
  "disabled:border-disabled disabled:bg-disabled disabled:text-on-disabled aria-disabled:border-disabled aria-disabled:bg-disabled aria-disabled:text-on-disabled"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border bg-clip-padding text-button whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none aria-disabled:pointer-events-none aria-invalid:border-danger aria-invalid:ring-3 aria-invalid:ring-danger/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: cn(
          "border-transparent bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed aria-expanded:bg-primary-hover",
          FILLED_DISABLED
        ),
        outline: cn(
          "border-border-default bg-background text-foreground hover:bg-button-secondary-hover active:bg-button-secondary-pressed aria-expanded:bg-button-secondary-hover",
          FILLED_DISABLED
        ),
        secondary: cn(
          "border-transparent bg-secondary text-secondary-foreground hover:bg-tertiary active:bg-tertiary aria-expanded:bg-tertiary",
          FILLED_DISABLED
        ),
        tertiary: cn(
          "border-transparent bg-inverse text-white hover:bg-inverse-hover active:bg-inverse-pressed aria-expanded:bg-inverse-hover",
          FILLED_DISABLED
        ),
        ghost:
          "border-transparent text-foreground hover:bg-button-secondary-hover active:bg-button-secondary-pressed aria-expanded:bg-button-secondary-hover disabled:text-on-disabled aria-disabled:text-on-disabled",
        destructive: cn(
          "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive-hover active:bg-destructive-pressed focus-visible:border-destructive focus-visible:ring-destructive/30",
          FILLED_DISABLED
        ),
        success: cn(
          "border-transparent bg-button-success text-white hover:bg-button-success-hover active:bg-button-success-pressed",
          FILLED_DISABLED
        ),
        link: "border-transparent text-brand underline-offset-4 hover:underline active:underline disabled:text-on-disabled aria-disabled:text-on-disabled",
      },
      size: {
        // Base, 32px.
        default: "h-8 gap-2 px-3",
        // Small, 24px. `xs` is the old name for the same size.
        xs: "h-6 gap-1.5 px-2 text-button-sm [&_svg:not([class*='size-'])]:size-3",
        sm: "h-6 gap-1.5 px-2 text-button-sm [&_svg:not([class*='size-'])]:size-3",
        // Large, 40px.
        lg: "h-10 gap-2 px-4",
        icon: "size-8",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-lg": "size-10",
      },
      // Figma's icon-button comes square (default) or as a circle.
      shape: {
        square: "",
        circle: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      shape: "square",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  shape = "square",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, shape, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
