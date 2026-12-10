import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

const BAR = "rounded-full bg-tertiary"
const BLOCK = "rounded-xl bg-tertiary"

/**
 * The report's outline while it loads: title and export button, three totals and the
 * table. Reporting has no loading frame, so this follows the dashboard's (pill bars,
 * 8px-radius blocks on bg/tertiary).
 */
export function AnalyticsSkeleton() {
  return (
    <div role="status" aria-live="polite" data-slot="loading-state" className="md:p-2">
      <span className="sr-only">Loading report</span>
      <div aria-hidden className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className={cn(BAR, "h-7 w-72 max-w-full")} />
          <Skeleton className={cn(BLOCK, "h-10 w-36 rounded-lg")} />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className={cn(BLOCK, "h-22 w-full sm:w-[242px]")} />
          ))}
        </div>
        <div className="mt-1 flex flex-col gap-2">
          <Skeleton className={cn(BAR, "h-5 w-40")} />
          <Skeleton className={cn(BLOCK, "h-40 w-full")} />
        </div>
      </div>
    </div>
  )
}
