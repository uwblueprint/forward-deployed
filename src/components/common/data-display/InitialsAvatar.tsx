import { cn } from "@/lib/utils"

/** Up to two initials: first and last word of the name, or "?" with no name. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "?"
  const first = words[0][0]
  const last = words.length > 1 ? words[words.length - 1][0] : ""
  return (first + last).toUpperCase()
}

export type InitialsAvatarProps = {
  name: string
  size?: "sm" | "md" | "lg"
  className?: string
}

const SIZES = {
  sm: "size-6 text-[0.625rem]",
  md: "size-8 text-xs",
  lg: "size-10 text-body-sm",
} as const

/**
 * A person shown as their initials (Figma "Volunteer CRM" table rows and note
 * authors). Decorative: the name always sits next to it as text.
 */
export function InitialsAvatar({ name, size = "md", className }: InitialsAvatarProps) {
  return (
    <span
      aria-hidden
      data-slot="initials-avatar"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-selected font-medium text-brand select-none",
        SIZES[size],
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  )
}
