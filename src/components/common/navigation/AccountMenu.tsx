"use client"

import { useRouter } from "next/navigation"
import { ChevronsUpDownIcon, LogOutIcon } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { InitialsAvatar } from "@/components/common/data-display/InitialsAvatar"
import { clearAllDrafts } from "@/components/common/forms"
import { cn } from "@/lib/utils"

type AccountMenuProps = {
  name: string
  email: string
  // Server Action from the auth feature (signOutAction), passed in by the layout.
  onSignOut: () => Promise<{ ok: boolean }>
  /** The person's own photo, shown in a circle in place of the initials tile. */
  avatarSrc?: string | null
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)
  return letters.toUpperCase()
}

// Sidebar footer from the Figma "Sidebar" (SidebarFooter: 32px avatar tile with 8px
// radius, name 14/24 Medium, email 12/20, chevrons; 44px tall).
export function AccountMenu({ name, email, onSignOut, avatarSrc }: AccountMenuProps) {
  const router = useRouter()

  async function signOut() {
    // Stay put if the session survived sign-out.
    const result = await onSignOut()
    if (!result.ok) {
      console.error("Sign out failed", result)
      return
    }
    clearAllDrafts()
    router.replace("/login")
    router.refresh()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${name}`}
        className={cn(
          "flex h-11 w-full items-center gap-2 rounded-lg pr-1 pl-2 text-left outline-none transition-colors",
          "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-sidebar-ring/50"
        )}
      >
        {avatarSrc ? (
          <InitialsAvatar name={name} src={avatarSrc} />
        ) : (
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-tertiary text-body-sm text-foreground"
          >
            {initials(name)}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body-sm font-medium">{name}</span>
          <span className="truncate text-caption-sm text-muted-foreground">{email}</span>
        </span>
        <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-56">
        <DropdownMenuItem onClick={signOut}>
          <LogOutIcon />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
