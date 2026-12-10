import { Avatar } from "@base-ui/react/avatar"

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
  /** sm 24px, md 32px, lg 40px (Figma avatar Small, Medium, Large). */
  size?: "sm" | "md" | "lg"
  /** A photo that fills the circle. The initials show until it loads, and if it fails. */
  src?: string | null
  className?: string
}

// Large uses body/Body Large (18/24). Medium and Small have no text style in Figma:
// they are the Large text scaled to the circle, 12.8/19.2 and 9.6/14.4.
const SIZES = {
  sm: "size-6 text-[0.6rem]/[0.9rem]",
  md: "size-8 text-[0.8rem]/[1.2rem]",
  lg: "size-10 text-body-lg",
} as const

const ROOT = "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-info-muted font-normal text-foreground select-none"

/**
 * A person shown as their photo or initials (Figma "avatar", Type Image and
 * Initials). Decorative: the name always sits next to it as text.
 */
export function InitialsAvatar({ name, size = "md", src, className }: InitialsAvatarProps) {
  const initials = initialsOf(name)

  if (!src) {
    return (
      <span aria-hidden data-slot="initials-avatar" className={cn(ROOT, SIZES[size], className)}>
        {initials}
      </span>
    )
  }

  return (
    <Avatar.Root aria-hidden data-slot="initials-avatar" className={cn(ROOT, SIZES[size], className)}>
      <Avatar.Image src={src} alt="" className="absolute inset-0 size-full object-cover" />
      <Avatar.Fallback>{initials}</Avatar.Fallback>
    </Avatar.Root>
  )
}
