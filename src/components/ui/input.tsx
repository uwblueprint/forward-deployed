import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Figma "field": 1px subtle border, 2px blue when focused, 2px red when invalid (the
// second pixel is a ring, so the box does not shift), grey when disabled. Sizes are
// Large 40 (16/24 text), Medium 32 and Small 28 (14/24 text).
const inputVariants = cva(
  "w-full min-w-0 rounded-lg border border-input bg-background transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-body-sm file:font-medium file:text-foreground placeholder:text-tertiary-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-disabled disabled:bg-disabled disabled:text-disabled-foreground disabled:placeholder:text-disabled-foreground aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger",
  {
    variants: {
      size: {
        lg: "h-10 px-3 py-2 text-body-md",
        default: "h-8 px-3 py-1 text-body-sm",
        sm: "h-7 px-2 py-0.5 text-body-sm",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

type InputProps = Omit<React.ComponentProps<"input">, "size"> &
  VariantProps<typeof inputVariants>

function Input({ className, type, size = "default", ...props }: InputProps) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      data-size={size}
      className={cn(inputVariants({ size }), className)}
      {...props}
    />
  )
}

export { Input, inputVariants }
export type { InputProps }
