import type { ComponentProps, ReactNode } from "react"

import { cn } from "@/lib/utils"

type DashboardLayoutProps = Omit<ComponentProps<"div">, "children"> & {
  main: ReactNode
  aside?: ReactNode
}

/**
 * Figma Admin Dashboard columns: the overview in an 848px column with the profile card
 * (240px) 22px to its right, level with the KPI cards. The shell pads 24px; Figma has 32.
 * Below 1280px the card drops under the overview.
 */
export function DashboardLayout({ main, aside, className, ...props }: DashboardLayoutProps) {
  return (
    <div className={cn("flex flex-col gap-6 md:p-2 xl:flex-row xl:items-start xl:gap-[22px]", className)} {...props}>
      <div className="flex min-w-0 flex-1 flex-col xl:max-w-[848px]">{main}</div>
      {aside && <div className="w-full sm:max-w-60 xl:mt-8 xl:w-60 xl:shrink-0">{aside}</div>}
    </div>
  )
}
