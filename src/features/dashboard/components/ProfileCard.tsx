import Link from "next/link"
import { SettingsIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type ProfileCardProps = {
  name: string
  email: string
  role: "admin" | "manager"
  className?: string
}

const ROLE_LABEL = { admin: "Administrator", manager: "Manager" } as const

/**
 * The signed-in staff member (Figma Admin Dashboard "Frame 77"): gradient top, avatar,
 * role, name, email, and a gear to Settings for admins (managers can't open Settings).
 * Figma also draws "See last event feedback" and "Events facilitated"; neither has
 * data behind it yet, so they are left out.
 */
export function ProfileCard({ name, email, role, className }: ProfileCardProps) {
  return (
    <section
      aria-label="Your profile"
      className={cn("overflow-hidden rounded-xl border bg-card shadow-slightly-elevated", className)}
    >
      <div className="flex flex-col gap-2 bg-linear-to-b from-primary/15 to-transparent px-4 pt-6 pb-4">
        <div className="flex items-start justify-between gap-2">
          <InitialsAvatar name={name} size="lg" />
          {role === "admin" && (
            <Link
              href="/admin/settings"
              aria-label="Settings"
              className={buttonVariants({ variant: "outline", size: "icon-sm", shape: "circle" })}
            >
              <SettingsIcon aria-hidden />
            </Link>
          )}
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="text-caption-sm text-tertiary-foreground">{ROLE_LABEL[role]}</span>
          <span className="truncate text-header-sm text-foreground">{name}</span>
          <span className="truncate text-caption-sm text-muted-foreground">{email}</span>
        </div>
      </div>
    </section>
  )
}
