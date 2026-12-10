import { ArrowUpRightIcon, FileTextIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export type DocumentLinkProps = {
  href: string
  /** The file's name, or what it is when the name isn't known. */
  name: string
  /** A second line, e.g. "PDF · 2.4 MB". */
  detail?: string
  className?: string
}

/**
 * A stored file shown as a chip that opens it in a new tab (Figma "Volunteer
 * CRM" > Documents). Read-only: the designers asked for no delete on these, so
 * the drawn × is an open arrow here.
 */
export function DocumentLink({ href, name, detail, className }: DocumentLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      // Spelled out: the two lines and icons would otherwise run together as one word.
      aria-label={`${detail ? `${name}, ${detail}` : name} (opens in a new tab)`}
      data-slot="document-link"
      className={cn(
        "flex w-full max-w-61 items-center gap-2.5 rounded-xl border border-border-default bg-background p-2 pr-3 transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
        className
      )}
    >
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
        <FileTextIcon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-caption-md font-medium text-foreground">{name}</span>
        {detail && <span className="truncate text-caption-sm text-muted-foreground">{detail}</span>}
      </span>
      <ArrowUpRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </a>
  )
}
