import { Breadcrumbs, type BreadcrumbItem, type BreadcrumbPlacement } from "./Breadcrumbs"

export type PageHeaderProps = {
  title: React.ReactNode
  /** Shown beside the title, e.g. a status chip. */
  badge?: React.ReactNode
  description?: React.ReactNode
  breadcrumbs?: BreadcrumbItem[]
  /**
   * "top-bar" moves the breadcrumbs into the shell's top bar, where the newest Figma
   * frames draw them ("‹ Events / Manage Event"). Defaults to "page" (above the title).
   */
  breadcrumbsPlacement?: BreadcrumbPlacement
  /** Buttons on the right of the title row. */
  actions?: React.ReactNode
  /** Shown before the title, e.g. an avatar. */
  leading?: React.ReactNode
}

/** A page's breadcrumb, title and actions (Figma "Volunteer CRM" page headers). */
export function PageHeader({
  title,
  badge,
  description,
  breadcrumbs,
  breadcrumbsPlacement = "page",
  actions,
  leading,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4">
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} placement={breadcrumbsPlacement} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-header-lg wrap-anywhere">{title}</h1>
              {badge}
            </div>
            {description && <p className="text-body-sm text-muted-foreground">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
