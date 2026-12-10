"use client"

import type { ReactNode } from "react"
import { HeartHandshakeIcon, HouseIcon, SettingsIcon } from "lucide-react"

import { AppShell, type NavItem } from "./AppShell"

/**
 * The volunteer sidebar, in one place to edit. Newest Volunteer Dashboard frames
 * ("Sidebar" 1366:48681): "Pages" → Homepage, Events; Settings pinned at the bottom.
 * `title` is what the top bar says on that page when it differs from the link.
 */
export const VOLUNTEER_NAV: { groupLabel: string; items: NavItem[]; utility: NavItem[] } = {
  groupLabel: "Pages",
  items: [
    { label: "Homepage", title: "Home", href: "/dashboard", icon: HouseIcon },
    { label: "Events", href: "/events", icon: HeartHandshakeIcon },
  ],
  // Opens as a modal over the current page; a direct visit shows the full page.
  utility: [{ label: "Settings", href: "/profile", icon: SettingsIcon }],
}

export const DEFAULT_VOLUNTEER_NAV_ITEMS = VOLUNTEER_NAV.items
export const DEFAULT_VOLUNTEER_UTILITY_NAV_ITEMS = VOLUNTEER_NAV.utility

type VolunteerShellProps = {
  children: ReactNode
  navItems?: NavItem[]
  utilityNavItems?: NavItem[]
  // Rendered in the sidebar footer, e.g. <AccountMenu />. Server-rendered by the layout.
  account?: ReactNode
  title?: string
}

// Same shell as the staff area, without the Create Event button.
export function VolunteerShell({
  navItems = VOLUNTEER_NAV.items,
  utilityNavItems = VOLUNTEER_NAV.utility,
  ...props
}: VolunteerShellProps) {
  return (
    <AppShell
      navLabel="Volunteer"
      navGroupLabel={VOLUNTEER_NAV.groupLabel}
      navItems={navItems}
      utilityNavItems={utilityNavItems}
      {...props}
    />
  )
}
