// No "use client": server components page through links with `getPageHref`, and a
// function prop could not cross into a client component.
import Link from "next/link"
import { cva } from "class-variance-authority"
import { ChevronLeftIcon, ChevronRightIcon, EllipsisIcon } from "lucide-react"

import { cn } from "@/lib/utils"

type PaginationBaseProps = {
  /** Current page, 1-based. A page past the end (a stale URL) marks no page as current. */
  page: number
  /** Number of pages; anything below 1 counts as 1. */
  pageCount: number
  /** Pages shown either side of the current one before the rest fold into an ellipsis. */
  siblingCount?: number
  /** Disables every control, e.g. while rows are loading. */
  disabled?: boolean
  className?: string
}

export type PaginationProps = PaginationBaseProps &
  (
    | {
        /** Client-side paging: called with the 1-based page to show. */
        onPageChange: (page: number) => void
        getPageHref?: never
      }
    | {
        /** Link paging: the URL of a 1-based page. */
        getPageHref: (page: number) => string
        onPageChange?: never
      }
  )

export type PaginationRangeItem = number | "start-ellipsis" | "end-ellipsis"

/**
 * The page numbers to show: always the first and last page, the current page with
 * `siblingCount` pages either side, and an ellipsis for each folded run. The list
 * keeps the same length while the current page moves, so the controls don't jump.
 */
export function paginationRange(page: number, pageCount: number, siblingCount = 1): PaginationRangeItem[] {
  const count = Math.max(1, Math.floor(pageCount))
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  // First, last, current, two ellipses, plus the siblings.
  const slots = siblingCount * 2 + 5
  if (count <= slots) return range(1, count)

  const current = Math.min(Math.max(page, 1), count)
  const left = Math.max(current - siblingCount, 1)
  const right = Math.min(current + siblingCount, count)
  // Fold only when at least two pages would hide behind the ellipsis.
  const foldStart = left > 3
  const foldEnd = right < count - 2
  const edgeRun = siblingCount * 2 + 3

  if (!foldStart) return [...range(1, edgeRun), "end-ellipsis", count]
  if (!foldEnd) return [1, "start-ellipsis", ...range(count - edgeRun + 1, count)]
  return [1, "start-ellipsis", ...range(left, right), "end-ellipsis", count]
}

// Figma "pagination-item": 36px, no fill, hover bg/hover, disabled text/disabled; the
// active page gets bg/primary and a border/default outline. The focus ring is ours.
const paginationItemVariants = cva(
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent text-button whitespace-nowrap text-foreground transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:text-disabled-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      kind: {
        page: "w-9 tabular-nums",
        step: "px-3",
      },
      active: {
        true: "border-border-default bg-background",
        false: "hover:bg-accent",
      },
    },
    defaultVariants: { kind: "page", active: false },
  }
)

type PageHandlers = {
  onPageChange?: (page: number) => void
  getPageHref?: (page: number) => string
}

type PaginationItemProps = PageHandlers & {
  target: number
  kind: "page" | "step"
  enabled: boolean
  active?: boolean
  label?: string
  children: React.ReactNode
}

function PaginationItem({
  target,
  kind,
  enabled,
  active = false,
  label,
  children,
  onPageChange,
  getPageHref,
}: PaginationItemProps) {
  const className = paginationItemVariants({ kind, active })
  const current = active ? "page" : undefined

  if (enabled && getPageHref) {
    return (
      <Link href={getPageHref(target)} aria-label={label} aria-current={current} className={className}>
        {children}
      </Link>
    )
  }
  return (
    <button
      type="button"
      disabled={!enabled}
      aria-label={label}
      aria-current={current}
      // Left off in link mode, where this may render on the server.
      onClick={onPageChange ? () => onPageChange(target) : undefined}
      className={className}
    >
      {children}
    </button>
  )
}

/**
 * Figma "pagination" (Standard): Previous, page numbers with ellipses, Next. Pass
 * `onPageChange` for client-side paging or `getPageHref` to page through URLs.
 * At either end Previous or Next is a disabled button.
 */
export function Pagination({
  page,
  pageCount,
  siblingCount = 1,
  disabled = false,
  className,
  onPageChange,
  getPageHref,
}: PaginationProps) {
  const count = Math.max(1, Math.floor(pageCount))
  const handlers: PageHandlers = { onPageChange, getPageHref }

  return (
    <nav aria-label="Pagination" className={cn("flex", className)}>
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          {/* Past the end (a stale URL), Previous goes back to the last real page. */}
          <PaginationItem kind="step" target={Math.min(page - 1, count)} enabled={!disabled && page > 1} {...handlers}>
            <ChevronLeftIcon aria-hidden />
            Previous
          </PaginationItem>
        </li>
        {paginationRange(page, count, siblingCount).map((item) => (
          <li key={item}>
            {typeof item === "number" ? (
              <PaginationItem
                kind="page"
                target={item}
                active={item === page}
                enabled={!disabled}
                label={`Page ${item}`}
                {...handlers}
              >
                {item}
              </PaginationItem>
            ) : (
              // Figma "pagination-ellipsis": decorative, not a control.
              <span aria-hidden className="flex size-9 items-center justify-center text-foreground">
                <EllipsisIcon className="size-4" />
              </span>
            )}
          </li>
        ))}
        <li>
          <PaginationItem kind="step" target={page + 1} enabled={!disabled && page < count} {...handlers}>
            Next
            <ChevronRightIcon aria-hidden />
          </PaginationItem>
        </li>
      </ul>
    </nav>
  )
}
