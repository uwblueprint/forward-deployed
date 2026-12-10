import { StatusChip } from "./StatusChip"

/** Short values as neutral chips, e.g. a volunteer's skills (Figma "Volunteer CRM": "Skills and interests"). */
export function TagList({ items, empty = "—" }: { items: string[]; empty?: string }) {
  if (items.length === 0) return <p className="text-body-sm text-muted-foreground">{empty}</p>

  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li key={item} className="max-w-full">
          {/* A chip is one line; a very long value is cut short instead of widening the page. */}
          <StatusChip tone="neutral" className="max-w-full">
            <span className="truncate">{item}</span>
          </StatusChip>
        </li>
      ))}
    </ul>
  )
}
