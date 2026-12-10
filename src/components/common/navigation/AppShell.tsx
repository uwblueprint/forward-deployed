"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from "react"
import { MenuIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, XIcon } from "lucide-react"

import { Drawer } from "@base-ui/react/drawer"
import { useRender } from "@base-ui/react/use-render"

import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type NavItem = {
  label: string
  href: string
  icon?: ComponentType<{ className?: string }>
}

// Figma "AppSidebar" variants. Admin collapses to an icon rail; the Volunteer
// variant (288px) is offcanvas: collapsing hides it instead of leaving a rail.
const SIDEBAR_VARIANTS = {
  icon: { expanded: "w-64", collapsed: "w-14" },
  offcanvas: { expanded: "w-72", collapsed: "invisible w-0 border-r-0" },
} as const

export type AppShellProps = {
  children: ReactNode
  navItems: NavItem[]
  // Pinned above the account menu at the bottom of the sidebar.
  utilityNavItems?: NavItem[]
  // Pages this person has no link to (e.g. admin-only ones for a manager). They never
  // show in the sidebar, but still name the top bar when someone lands there.
  titleOnlyItems?: NavItem[]
  // Accessible name of the <nav>, e.g. "Admin" or "Volunteer".
  navLabel: string
  // Rendered in the sidebar footer, e.g. <AccountMenu />. Server-rendered by the layout.
  account?: ReactNode
  // The one thing people come here to do, as a button above the links (Figma: "Create Event").
  primaryAction?: NavItem
  title?: string
  collapsible?: keyof typeof SIDEBAR_VARIANTS
  // Which end of the header holds the mobile menu button.
  mobileMenuSide?: "start" | "end"
}

export function AppShell({
  children,
  navItems,
  utilityNavItems = [],
  titleOnlyItems = [],
  navLabel,
  account,
  primaryAction,
  title = "UW Blueprint",
  collapsible = "icon",
  mobileMenuSide = "start",
}: AppShellProps) {
  const pathname = usePathname()
  const activeItem = findActiveItem(pathname, [...navItems, ...utilityNavItems])
  const pageTitle = (activeItem ?? findActiveItem(pathname, titleOnlyItems))?.label ?? title
  // Desktop: full sidebar vs collapsed (rail or hidden). Mobile: closed vs a menu that drops down from the top bar.
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const navId = useId()
  // <main> is the scroll container and outlives navigation, so a new page
  // would otherwise open at the last page's scroll position.
  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [pathname])
  const widths = SIDEBAR_VARIANTS[collapsible]
  // Only the icon variant renders a compact rail; offcanvas is simply hidden.
  const rail = collapsible === "icon" && collapsed

  // The drawer is mobile-only: close it if the viewport grows to desktop width,
  // or its modal backdrop would keep trapping focus over the desktop sidebar.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)")
    const close = () => desktop.matches && setMobileOpen(false)
    desktop.addEventListener("change", close)
    return () => desktop.removeEventListener("change", close)
  }, [])

  return (
    // The shell is exactly one screen tall and only <main> scrolls, so the
    // sidebar and header stay put and the scrollbar sits beside the content.
    <div className="flex h-svh overflow-hidden bg-canvas text-foreground">
      {/* Desktop sidebar. `hidden` (display: none) on mobile keeps its links out of the tab order. */}
      <aside
        id={navId}
        data-collapsed={rail}
        className={cn(
          "group/sidebar hidden h-full shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex",
          collapsed ? widths.collapsed : widths.expanded
        )}
      >
        <SidebarHeader title={title} collapsed={rail} />
        {primaryAction && <PrimaryAction item={primaryAction} collapsed={rail} />}
        <ShellNav
          label={navLabel}
          navItems={navItems}
          utilityNavItems={utilityNavItems}
          activeHref={activeItem?.href}
          collapsed={rail}
        />
        {account && <div className="p-2">{account}</div>}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-canvas px-4">
          {/* Mobile drawer. Base UI unmounts it while closed, traps focus while open,
              closes on Escape / outside click, and returns focus to the trigger. */}
          <Drawer.Root open={mobileOpen} onOpenChange={setMobileOpen} swipeDirection="up">
            <Drawer.Trigger
              render={
                <Button
                  variant={mobileMenuSide === "end" ? "outline" : "ghost"}
                  size="icon-sm"
                  className={cn("md:hidden", mobileMenuSide === "end" && "order-last ml-auto")}
                  aria-label="Open navigation"
                />
              }
            >
              <MenuIcon />
            </Drawer.Trigger>
            <Drawer.Portal>
              <Drawer.Backdrop className="fixed inset-0 z-30 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
              <Drawer.Viewport className="fixed inset-0 z-40 pointer-events-none">
                <Drawer.Popup
                  className={cn(
                    // Drops down from the top bar, full width, and scrolls inside if the links don't fit.
                    "pointer-events-auto fixed inset-x-0 top-0 flex max-h-[85svh] flex-col rounded-b-xl border-b border-sidebar-border bg-sidebar text-sidebar-foreground shadow-lg outline-none",
                    "translate-y-(--drawer-swipe-movement-y) transition-transform duration-200",
                    "data-ending-style:-translate-y-full data-starting-style:-translate-y-full"
                  )}
                >
                  <div className="flex h-14 items-center justify-between px-3">
                    <Drawer.Title className="flex min-w-0 items-center gap-2 font-medium">
                      <BrandMark />
                      <span className="truncate">{title}</span>
                    </Drawer.Title>
                    <Drawer.Close
                      render={
                        <Button variant="ghost" size="icon-sm" aria-label="Close navigation" />
                      }
                    >
                      <XIcon />
                    </Drawer.Close>
                  </div>
                  {primaryAction && <PrimaryAction item={primaryAction} onNavigate={() => setMobileOpen(false)} />}
                  <ShellNav
                    label={navLabel}
                    navItems={navItems}
                    utilityNavItems={utilityNavItems}
                    activeHref={activeItem?.href}
                    onNavigate={() => setMobileOpen(false)}
                  />
                  {account && <div className="p-2">{account}</div>}
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>

          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden md:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-controls={navId}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
          </Button>
          <span className="truncate font-medium">{pageTitle}</span>
        </header>

        <main ref={mainRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  )
}

// The most specific matching item, so /events/archive marks only an "/events/archive"
// link (when there is one) as current, not "/events" too.
function findActiveItem(pathname: string, items: NavItem[]) {
  return items
    .filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`))
    .reduce<NavItem | undefined>((best, item) => (!best || item.href.length > best.href.length ? item : best), undefined)
}

// The UW Blueprint mark, shown as a circle. Decorative: the title beside it names the app.
function BrandMark() {
  return <Image src="/brand/uwblueprint.png" alt="" width={28} height={28} className="size-7 shrink-0 rounded-full" />
}

function SidebarHeader({ title, collapsed }: { title: string; collapsed: boolean }) {
  return (
    <div className={cn("flex h-14 items-center gap-2 px-4", collapsed && "justify-center px-0")}>
      <BrandMark />
      <span className={cn("truncate font-medium", collapsed && "sr-only")}>{title}</span>
    </div>
  )
}

function PrimaryAction({
  item: { label, href, icon: Icon },
  collapsed = false,
  onNavigate,
}: {
  item: NavItem
  collapsed?: boolean
  onNavigate?: () => void
}) {
  return (
    <div className="px-2 pb-1">
      <Link
        href={href}
        onClick={onNavigate}
        title={collapsed ? label : undefined}
        className={cn(buttonVariants(), "w-full", collapsed && "px-0")}
      >
        {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
        <span className={cn("truncate", collapsed && "sr-only")}>{label}</span>
      </Link>
    </div>
  )
}

type ShellNavProps = {
  label: string
  navItems: NavItem[]
  utilityNavItems: NavItem[]
  activeHref?: string
  collapsed?: boolean
  onNavigate?: () => void
}

function ShellNav({
  label,
  navItems,
  utilityNavItems,
  activeHref,
  collapsed = false,
  onNavigate,
}: ShellNavProps) {
  const renderItems = (items: NavItem[]) =>
    items.map(({ label: itemLabel, href, icon: Icon }) => {
      const active = href === activeHref
      return (
        <li key={href}>
          <NavLink
            render={<Link href={href} />}
            aria-current={active ? "page" : undefined}
            title={collapsed ? itemLabel : undefined}
            onClick={onNavigate}
            className={cn(
              "flex h-9 w-full items-center gap-2 rounded-lg px-2 text-body-sm outline-none transition-colors",
              "focus-visible:ring-3 focus-visible:ring-sidebar-ring/50 [&_svg]:size-4 [&_svg]:shrink-0",
              // Selected = brand tint (Figma bg/selected + text/brand); hover = neutral (bg/hover).
              active
                ? "bg-selected text-brand"
                : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              collapsed && "justify-center px-0"
            )}
          >
            {Icon && <Icon />}
            <span className={cn("truncate", collapsed && "sr-only")}>{itemLabel}</span>
          </NavLink>
        </li>
      )
    })

  return (
    <nav aria-label={label} className="flex flex-1 flex-col overflow-y-auto p-2">
      <ul className="flex flex-col gap-1">{renderItems(navItems)}</ul>
      {utilityNavItems.length > 0 && (
        <ul className="mt-auto flex flex-col gap-1 pt-2">{renderItems(utilityNavItems)}</ul>
      )}
    </nav>
  )
}

// Base UI `render` composition: the caller's element (e.g. next/link) becomes the
// rendered node, so it stays a real link instead of a role="button" element.
function NavLink({ render, ...props }: useRender.ComponentProps<"a">) {
  return useRender({ defaultTagName: "a", render, props })
}
