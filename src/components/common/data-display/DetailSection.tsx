import { cn } from "@/lib/utils"

export type DetailSectionProps = {
  title: string
  description?: React.ReactNode
  /** A button or link on the right of the heading. */
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}

/**
 * A titled block on a detail page (Figma "Volunteer CRM": "Basic Information",
 * "Skills and interests"). Stack several inside <DetailSections> to get the
 * rules between them.
 */
export function DetailSection({ title, description, action, children, className }: DetailSectionProps) {
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-header-sm">{title}</h2>
          {description && <p className="text-body-sm text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  )
}

/** Stacks sections with a rule between each. */
export function DetailSections({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-col divide-y [&>*]:py-6 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0", className)}>{children}</div>
}

/** Label and value rows: the label column lines up down the list. */
export function DetailList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dl className={cn("flex flex-col gap-2.5", className)}>{children}</dl>
}

export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[8.5rem_1fr] sm:gap-4">
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd className="text-body-sm wrap-anywhere whitespace-pre-wrap">{children || "—"}</dd>
    </div>
  )
}
