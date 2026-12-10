import Image from "next/image"
import type { ReactNode } from "react"

import { LoadingState } from "@/components/common/states"
import { Skeleton } from "@/components/ui/skeleton"

const BLOCK = "bg-tertiary"

/**
 * The shell's outline while the layout checks who is signed in (Figma Admin Dashboard
 * / Loading: "The shell is available while the overview loads"). It names no pages,
 * so nobody sees links before their role is known.
 */
export function AppShellSkeleton({ title = "UW Blueprint", children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="flex h-svh overflow-hidden bg-canvas text-foreground">
      <div
        aria-hidden
        className="hidden w-66 shrink-0 flex-col gap-4 border-r border-sidebar-border bg-sidebar p-4 md:flex"
      >
        <div className="flex flex-col gap-2">
          <div className="flex h-11 items-center gap-2">
            <Image src="/brand/uwblueprint.png" alt="" width={32} height={32} className="size-8 shrink-0 rounded-full" />
            <span className="truncate text-header-sm">{title}</span>
          </div>
          <Skeleton className={`h-9 w-full rounded-lg ${BLOCK}`} />
        </div>
        <div className="flex flex-col gap-1">
          <Skeleton className={`h-5 w-12 rounded-full ${BLOCK}`} />
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className={`h-9 w-full rounded-lg ${BLOCK}`} />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div aria-hidden className="flex h-[57px] shrink-0 items-center border-b bg-canvas p-3 md:h-[49px]">
          <Skeleton className={`h-5 w-32 rounded-full ${BLOCK}`} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">{children ?? <LoadingState />}</div>
      </div>
    </div>
  )
}
