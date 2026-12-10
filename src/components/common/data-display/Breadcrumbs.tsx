import Link from "next/link"
import { ChevronLeftIcon } from "lucide-react"

import { TopBarTrail } from "@/components/common/navigation/TopBarTrail"
import { cn } from "@/lib/utils"

export type BreadcrumbItem = {
  label: string
  /** Leave out for the current page. */
  href?: string
}

/** "page": above the page title. "top-bar": in the shell's top bar (Figma page-header, Desktop Inner). */
export type BreadcrumbPlacement = "page" | "top-bar"

const STYLES = {
  // Figma "Volunteer CRM" page headers: 14/24, text/secondary parents.
  page: {
    nav: "gap-1.5 text-body-sm",
    back: "-ml-1 p-0.5 text-muted-foreground hover:text-foreground",
    icon: "size-4",
    list: "gap-1.5",
    parent: "text-muted-foreground hover:text-foreground",
    current: "font-medium text-foreground",
  },
  // Figma "page-header" Desktop Inner: 24px chevron, 16/24 Medium, text/tertiary parents, 4px gaps.
  "top-bar": {
    nav: "gap-2 text-header-sm",
    back: "text-foreground hover:text-muted-foreground",
    icon: "size-6",
    list: "gap-1",
    parent: "text-tertiary-foreground hover:text-foreground",
    current: "text-foreground",
  },
} as const

/**
 * The trail itself, drawn for one placement. Pages use <Breadcrumbs />; the shell
 * draws the top-bar copy with this.
 */
export function BreadcrumbTrail({
  items,
  appearance = "page",
}: {
  items: BreadcrumbItem[]
  appearance?: BreadcrumbPlacement
}) {
  const parent = [...items].reverse().find((item) => item.href)
  const style = STYLES[appearance]

  return (
    <nav aria-label="Breadcrumb" className={cn("flex min-w-0 items-center", style.nav)}>
      {parent?.href && (
        <Link
          href={parent.href}
          aria-label={`Back to ${parent.label}`}
          className={cn(
            "shrink-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            style.back
          )}
        >
          <ChevronLeftIcon aria-hidden className={style.icon} strokeWidth={appearance === "top-bar" ? 1.5 : 2} />
        </Link>
      )}
      <ol className={cn("flex min-w-0 items-center", style.list)}>
        {items.map((item, index) => {
          const last = index === items.length - 1
          return (
            <li key={`${item.label}-${index}`} className={cn("flex min-w-0 items-center", style.list)}>
              {item.href && !last ? (
                <Link href={item.href} className={cn("truncate", style.parent)}>
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={cn("truncate", style.current)}>
                  {item.label}
                </span>
              )}
              {!last && (
                <span aria-hidden className={appearance === "top-bar" ? "text-tertiary-foreground" : "text-muted-foreground"}>
                  /
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * The trail above a page title (Figma "Volunteer CRM": "‹ Volunteers / Profile").
 * The arrow goes to the nearest parent that has a link.
 *
 * With placement="top-bar" the trail moves into the shell's top bar, where the newest
 * Figma frames draw it, and nothing renders here; outside a shell it stays in place.
 */
export function Breadcrumbs({
  items,
  placement = "page",
}: {
  items: BreadcrumbItem[]
  placement?: BreadcrumbPlacement
}) {
  const trail = <BreadcrumbTrail items={items} />
  return placement === "top-bar" ? <TopBarTrail items={items}>{trail}</TopBarTrail> : trail
}
