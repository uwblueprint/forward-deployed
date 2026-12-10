"use client"

import type { ReactNode } from "react"
import { ChartColumnIcon, HeartHandshakeIcon, HouseIcon, PlusIcon, SettingsIcon, UsersIcon } from "lucide-react"

import { AppShell, type NavItem } from "./AppShell"

export type AdminNavItem = Omit<NavItem, "children"> & {
  // Shown only when the shell's `isAdmin` is true, e.g. settings managers can't open.
  adminOnly?: boolean
  children?: AdminNavItem[]
}

// The newest staff frames (Volunteer CRM, 1622:47458; Design System "Sidebar"): "Pages",
// with Volunteers holding "All Volunteers" and "Applications". The top bar says "Home".
export const DEFAULT_ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { label: "Homepage", title: "Home", href: "/admin/dashboard", icon: HouseIcon },
  {
    label: "Volunteers",
    href: "/admin/volunteers",
    icon: UsersIcon,
    children: [
      { label: "All Volunteers", href: "/admin/volunteers/directory" },
      { label: "Applications", href: "/admin/applications" },
    ],
  },
  { label: "Events", href: "/admin/events", icon: HeartHandshakeIcon },
  { label: "Reporting & Analytics", href: "/admin/analytics", icon: ChartColumnIcon },
]

// Pinned above the account menu at the bottom of the sidebar.
export const DEFAULT_ADMIN_UTILITY_NAV_ITEMS: AdminNavItem[] = [
  { label: "Settings", href: "/admin/settings", icon: SettingsIcon, adminOnly: true },
]

type AdminShellProps = {
  children: ReactNode
  navItems?: AdminNavItem[]
  utilityNavItems?: AdminNavItem[]
  // Rendered in the sidebar footer, e.g. <AccountMenu />. Server-rendered by the layout.
  account?: ReactNode
  title?: string
  // Shows the adminOnly items; leave it out for managers. Only hides links,
  // so each page still checks the role itself.
  isAdmin?: boolean
}

export function AdminShell({
  navItems = DEFAULT_ADMIN_NAV_ITEMS,
  utilityNavItems = DEFAULT_ADMIN_UTILITY_NAV_ITEMS,
  isAdmin = false,
  ...props
}: AdminShellProps) {
  const visible = (item: AdminNavItem) => isAdmin || !item.adminOnly
  const shown = (items: AdminNavItem[]): NavItem[] =>
    items.filter(visible).map((item) => (item.children ? { ...item, children: shown(item.children) } : item))
  const all = [...navItems, ...utilityNavItems].flatMap((item) => [item, ...(item.children ?? [])])

  return (
    <AppShell
      navLabel="Admin"
      navGroupLabel="Pages"
      navItems={shown(navItems)}
      utilityNavItems={shown(utilityNavItems)}
      titleOnlyItems={all.filter((item) => !visible(item))}
      primaryAction={{ label: "Create Event", href: "/admin/events/new", icon: PlusIcon }}
      {...props}
    />
  )
}
