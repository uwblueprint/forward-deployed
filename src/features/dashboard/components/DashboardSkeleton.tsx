import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

import { DashboardLayout } from "./DashboardLayout"

// Figma skeleton fill is bg/tertiary; bars are pills, blocks have the cards' 8px radius.
const BAR = "h-[18px] w-[190px] max-w-full rounded-full bg-tertiary"
const BLOCK = "rounded-xl bg-tertiary"

/** Figma "Admin Dashboard / Loading": the page's own outline while the overview loads. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-live="polite" data-slot="loading-state">
      <span className="sr-only">Loading dashboard</span>
      <DashboardLayout
        aria-hidden
        main={
          <>
            <div className="flex flex-col gap-4">
              <Skeleton className={BAR} />
              <div className="flex flex-wrap gap-2">
                <Skeleton className={cn(BLOCK, "h-22 w-full sm:w-[242px]")} />
                <Skeleton className={cn(BLOCK, "h-22 w-full sm:w-[242px]")} />
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-4">
              <Skeleton className={cn(BAR, "h-[21px]")} />
              <div className="flex flex-col gap-3.5">
                {Array.from({ length: 3 }, (_, i) => (
                  <Skeleton key={i} className={cn(BLOCK, "h-[134px] w-full")} />
                ))}
              </div>
            </div>
          </>
        }
        aside={<Skeleton className={cn(BLOCK, "h-[285px] w-full")} />}
      />
    </div>
  )
}
