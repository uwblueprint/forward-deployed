/** Short values as neutral pills, e.g. a volunteer's skills (Figma "Volunteer CRM": "Skills and interests"). */
export function TagList({ items, empty = "—" }: { items: string[]; empty?: string }) {
  if (items.length === 0) return <p className="text-body-sm text-muted-foreground">{empty}</p>

  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li key={item} className="rounded-full bg-muted px-2.5 py-0.5 text-caption-md text-foreground">
          {item}
        </li>
      ))}
    </ul>
  )
}
