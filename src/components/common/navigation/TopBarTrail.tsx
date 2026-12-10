"use client"

import { createContext, useContext, useId, useLayoutEffect, type ReactNode } from "react"

import type { BreadcrumbItem } from "@/components/common/data-display/Breadcrumbs"

/** Set (or with null, clear) one page's trail in the shell's top bar. */
export type RegisterTopBarTrail = (id: string, items: BreadcrumbItem[] | null) => void

const TopBarTrailContext = createContext<RegisterTopBarTrail | null>(null)

/** Provided by AppShell, so pages inside it can put their breadcrumb in its top bar. */
export const TopBarTrailProvider = TopBarTrailContext.Provider

/**
 * Hands `items` to the surrounding shell, which shows them in its top bar (Figma
 * "page-header", Desktop Inner: "‹ Volunteers / Applications"), and renders nothing
 * in place. Outside a shell (tests, the auth pages) it renders `children` instead.
 */
export function TopBarTrail({ items, children }: { items: BreadcrumbItem[]; children?: ReactNode }) {
  const register = useContext(TopBarTrailContext)
  const id = useId()
  // By value, so a parent that rebuilds the same array each render doesn't loop.
  const key = JSON.stringify(items)

  // Layout effect: the new trail is in place before the browser paints the page.
  useLayoutEffect(() => {
    if (!register) return
    register(id, JSON.parse(key) as BreadcrumbItem[])
    return () => register(id, null)
  }, [register, id, key])

  return register ? null : children
}
