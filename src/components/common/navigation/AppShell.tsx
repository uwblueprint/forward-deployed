"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from "react"
import { MenuIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, XIcon } from "lucide-react"

import { Drawer } from "@base-ui/react/drawer"
import { useRender } from "@base-ui/react/use-render"

import { BreadcrumbTrail, type BreadcrumbItem } from "@/components/common/data-display/Breadcrumbs"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { TopBarTrailProvider, type RegisterTopBarTrail } from "./TopBarTrail"

export type NavItem = {
  label: string
  href: string
  icon?: ComponentType<{ className?: string }>
  /** The top bar's name for this page when it differs from the link (Figma: link "Homepage", top bar "Home"). */
  title?: string
  /** Links indented under this one (Figma "Navigation subitem"). Drawn without icons. */
  children?: NavItem[]
}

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
  // Small heading above the links (Figma: "Pages").
  navGroupLabel?: string
  // Rendered in the sidebar footer, e.g. <AccountMenu />. Server-rendered by the layout.
  account?: ReactNode
  // The one thing people come here to do, as a button above the links (Figma: "Create Event").
  primaryAction?: NavItem
  title?: string
  // Which end of the phone top bar holds the menu button (Figma page-header Mobile: the end).
  mobileMenuSide?: "start" | "end"
}

type NavEntry = { item: NavItem; parent?: NavItem }

// Figma "Sidebar": 264px. Its description: "Offcanvas behavior hides the sidebar; it does
// not collapse to an icon rail", so collapsing hides it entirely.
const SIDEBAR_WIDTH = "w-66"

export function AppShell({
  children,
  navItems,
  utilityNavItems = [],
  titleOnlyItems = [],
  navLabel,
  navGroupLabel,
  account,
  primaryAction,
  title = "UW Blueprint",
  mobileMenuSide = "end",
}: AppShellProps) {
  const pathname = usePathname()
  const active = findActiveEntry(pathname, flatten([...navItems, ...utilityNavItems]))
  const titleItem = active?.item ?? findActiveEntry(pathname, flatten(titleOnlyItems))?.item
  const pageTitle = titleItem ? (titleItem.title ?? titleItem.label) : title
  const trail = useTopBarTrails()

  // Desktop: sidebar shown vs hidden. Mobile: closed vs a menu that drops down from the top bar.
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const navId = useId()
  const collapseRef = useRef<HTMLButtonElement>(null)
  const expandRef = useRef<HTMLButtonElement>(null)
  // The button just pressed disappears with the sidebar (or the top-bar button does when
  // it comes back), so focus moves to its counterpart instead of falling to <body>.
  const moveFocus = useRef(false)
  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    const counterpart = collapsed ? expandRef.current : collapseRef.current
    counterpart?.focus()
  }, [collapsed])
  const toggle = (next: boolean) => {
    moveFocus.current = true
    setCollapsed(next)
  }

  // <main> is the scroll container and outlives navigation, so a new page
  // would otherwise open at the last page's scroll position.
  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [pathname])

  // The drawer is mobile-only: close it if the viewport grows to desktop width,
  // or its modal backdrop would keep trapping focus over the desktop sidebar.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)")
    const close = () => desktop.matches && setMobileOpen(false)
    desktop.addEventListener("change", close)
    return () => desktop.removeEventListener("change", close)
  }, [])

  const nav = (onNavigate?: () => void) => (
    <ShellNav
      label={navLabel}
      groupLabel={navGroupLabel}
      navItems={navItems}
      utilityNavItems={utilityNavItems}
      active={active}
      onNavigate={onNavigate}
    />
  )

  return (
    <TopBarTrailProvider value={trail.register}>
      {/* The shell is exactly one screen tall and only <main> scrolls, so the
          sidebar and header stay put and the scrollbar sits beside the content. */}
      <div className="flex h-svh overflow-hidden bg-canvas text-foreground">
        {/* Desktop sidebar. `hidden` (display: none) on mobile keeps its links out of the tab order.
            The inner column keeps its width while the outer one animates, so nothing reflows. */}
        <aside
          id={navId}
          className={cn(
            "hidden h-full shrink-0 overflow-hidden transition-[width] duration-200 md:block",
            collapsed ? "invisible w-0" : SIDEBAR_WIDTH
          )}
        >
          <div
            className={cn(
              "flex h-full flex-col gap-4 border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground",
              SIDEBAR_WIDTH
            )}
          >
            <div className="flex flex-col gap-2">
              <div className="flex h-11 items-center gap-2">
                <BrandMark />
                <span className="min-w-0 flex-1 truncate text-header-sm">{title}</span>
                <Button
                  ref={collapseRef}
                  variant="ghost"
                  size="icon-sm"
                  className="text-tertiary-foreground hover:text-foreground"
                  aria-label="Collapse sidebar"
                  aria-controls={navId}
                  aria-expanded
                  onClick={() => toggle(true)}
                >
                  <PanelLeftCloseIcon className="size-4" />
                </Button>
              </div>
              {primaryAction && <PrimaryAction item={primaryAction} />}
            </div>
            {nav()}
            {account && <div>{account}</div>}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Figma page-header: 49px on desktop (12px padding around a 24px line), 57px on
              phones where the 32px menu button sets the height. */}
          <header className="z-20 flex shrink-0 items-center gap-2 border-b bg-canvas p-3">
            {collapsed && (
              <Button
                ref={expandRef}
                variant="ghost"
                size="icon-sm"
                className="hidden md:inline-flex"
                aria-label="Expand sidebar"
                aria-controls={navId}
                aria-expanded={false}
                onClick={() => toggle(false)}
              >
                <PanelLeftOpenIcon className="size-4" />
              </Button>
            )}
            {trail.items ? (
              <BreadcrumbTrail items={trail.items} appearance="top-bar" />
            ) : (
              <span className="min-w-0 truncate text-header-sm">{pageTitle}</span>
            )}

            {/* Mobile drawer. Base UI unmounts it while closed, traps focus while open,
                closes on Escape / outside click, and returns focus to the trigger. */}
            <Drawer.Root open={mobileOpen} onOpenChange={setMobileOpen} swipeDirection="up">
              <Drawer.Trigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className={cn("md:hidden", mobileMenuSide === "end" ? "ml-auto" : "-order-1")}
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
                      "pointer-events-auto fixed inset-x-0 top-0 flex max-h-[85svh] flex-col gap-4 rounded-b-xl border-b border-sidebar-border bg-sidebar p-4 text-sidebar-foreground shadow-elevated outline-none",
                      "translate-y-(--drawer-swipe-movement-y) transition-transform duration-200",
                      "data-ending-style:-translate-y-full data-starting-style:-translate-y-full"
                    )}
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex h-11 items-center justify-between gap-2">
                        <Drawer.Title className="flex min-w-0 items-center gap-2 text-header-sm">
                          <BrandMark />
                          <span className="truncate">{title}</span>
                        </Drawer.Title>
                        <Drawer.Close
                          render={<Button variant="ghost" size="icon" aria-label="Close navigation" />}
                        >
                          <XIcon />
                        </Drawer.Close>
                      </div>
                      {primaryAction && <PrimaryAction item={primaryAction} onNavigate={() => setMobileOpen(false)} />}
                    </div>
                    {nav(() => setMobileOpen(false))}
                    {account && <div>{account}</div>}
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </header>

          <main ref={mainRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
            {children}
          </main>
        </div>
      </div>
    </TopBarTrailProvider>
  )
}

// Trails pages hand to the top bar (see TopBarTrail). The most recently mounted one shows.
function useTopBarTrails() {
  const [trails, setTrails] = useState<{ id: string; items: BreadcrumbItem[] }[]>([])
  const register = useCallback<RegisterTopBarTrail>((id, items) => {
    setTrails((current) => {
      const others = current.filter((trail) => trail.id !== id)
      return items && items.length > 0 ? [...others, { id, items }] : others
    })
  }, [])
  return { register, items: trails.at(-1)?.items }
}

function flatten(items: NavItem[]): NavEntry[] {
  return items.flatMap((item) => [{ item }, ...(item.children ?? []).map((child) => ({ item: child, parent: item }))])
}

// The most specific matching link, so /events/archive marks only an "/events/archive"
// link (when there is one) as current, not "/events" too. On a tie the nested link wins:
// "All Volunteers" is the current page, not its parent "Volunteers" with the same href.
function findActiveEntry(pathname: string, entries: NavEntry[]) {
  return entries
    .filter(({ item: { href } }) => pathname === href || pathname.startsWith(`${href}/`))
    .reduce<NavEntry | undefined>((best, entry) => {
      if (!best) return entry
      const longer = entry.item.href.length - best.item.href.length
      return longer > 0 || (longer === 0 && entry.parent && !best.parent) ? entry : best
    }, undefined)
}

// The UW Blueprint mark, shown as a circle. Decorative: the title beside it names the app.
function BrandMark() {
  return <Image src="/brand/uwblueprint.png" alt="" width={32} height={32} className="size-8 shrink-0 rounded-full" />
}

function PrimaryAction({ item: { label, href, icon: Icon }, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  // Figma: 36px tall, Regular 14/24, 8px between icon and label.
  return (
    <Link href={href} onClick={onNavigate} className={cn(buttonVariants(), "h-9 w-full gap-2 font-normal")}>
      {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
      <span className="truncate">{label}</span>
    </Link>
  )
}

type ShellNavProps = {
  label: string
  groupLabel?: string
  navItems: NavItem[]
  utilityNavItems: NavItem[]
  active?: NavEntry
  onNavigate?: () => void
}

function ShellNav({ label, groupLabel, navItems, utilityNavItems, active, onNavigate }: ShellNavProps) {
  const groupId = useId()

  const renderItems = (items: NavItem[], parent?: NavItem) =>
    items.map((item) => {
      const current = active?.item === item
      // Figma: a section's own row stays highlighted while one of its sub-pages is open.
      const highlighted = !parent && (current || active?.parent === item)
      return (
        <li key={`${item.label}-${item.href}`} className="flex flex-col gap-1">
          <NavLink
            render={<Link href={item.href} />}
            aria-current={current ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "flex h-9 w-full items-center gap-2 rounded-lg px-2 text-body-sm outline-none transition-colors",
              "focus-visible:ring-3 focus-visible:ring-sidebar-ring/50 [&_svg]:size-4 [&_svg]:shrink-0",
              // Sub-items line up with their parent's label (8px padding + 16px icon + 8px gap).
              parent && "pl-8",
              // Selected = brand tint (Figma bg/selected + text/brand); hover = neutral (bg/hover).
              highlighted ? "bg-selected text-brand" : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              // The open sub-page is not tinted (its section is), so weight marks it.
              parent && current && "font-medium"
            )}
          >
            {!parent && item.icon && <item.icon />}
            <span className="truncate">{item.label}</span>
          </NavLink>
          {!parent && item.children && item.children.length > 0 && (
            <ul className="flex flex-col gap-1">{renderItems(item.children, item)}</ul>
          )}
        </li>
      )
    })

  return (
    // -m-1 p-1 leaves room for the focus rings inside the scroll area.
    <nav aria-label={label} className="-m-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-1">
      <div className="flex flex-col gap-1">
        {groupLabel && (
          <span id={groupId} className="text-caption-sm text-muted-foreground">
            {groupLabel}
          </span>
        )}
        <ul aria-labelledby={groupLabel ? groupId : undefined} className="flex flex-col gap-1">
          {renderItems(navItems)}
        </ul>
      </div>
      {utilityNavItems.length > 0 && <ul className="mt-auto flex flex-col gap-1">{renderItems(utilityNavItems)}</ul>}
    </nav>
  )
}

// Base UI `render` composition: the caller's element (e.g. next/link) becomes the
// rendered node, so it stays a real link instead of a role="button" element.
function NavLink({ render, ...props }: useRender.ComponentProps<"a">) {
  return useRender({ defaultTagName: "a", render, props })
}
