import { cn } from "@/lib/utils"

export type PanelProps = {
  title: string
  description?: React.ReactNode
  /** A button or link on the right of the heading. */
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}

/**
 * A bordered box with a heading, for content that sits beside the main column
 * (Figma "Volunteer CRM": "Internal notes"). Use DetailSection for the main
 * column itself; it has no box. Drawn as a Figma card: bg/primary, 1px
 * border/subtle, 8px radius, no shadow.
 */
export function Panel({ title, description, action, children, className }: PanelProps) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-header-sm">{title}</h2>
          {description && <p className="text-caption-md text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  )
}
