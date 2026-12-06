import Link from "next/link"
import { ChevronLeftIcon } from "lucide-react"

export type BreadcrumbItem = {
  label: string
  /** Leave out for the current page. */
  href?: string
}

/**
 * The trail above a page title (Figma "Volunteer CRM": "‹ Volunteers / Profile").
 * The arrow goes to the nearest parent that has a link.
 */
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  const parent = [...items].reverse().find((item) => item.href)

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-body-sm">
      {parent?.href && (
        <Link
          href={parent.href}
          aria-label={`Back to ${parent.label}`}
          className="-ml-1 rounded-sm p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ChevronLeftIcon aria-hidden className="size-4" />
        </Link>
      )}
      <ol className="flex min-w-0 items-center gap-1.5">
        {items.map((item, index) => {
          const last = index === items.length - 1
          return (
            <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
              {item.href && !last ? (
                <Link href={item.href} className="truncate text-muted-foreground hover:text-foreground">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className="truncate font-medium text-foreground">
                  {item.label}
                </span>
              )}
              {!last && (
                <span aria-hidden className="text-muted-foreground">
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
