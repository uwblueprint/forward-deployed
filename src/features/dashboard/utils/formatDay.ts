import { EVENT_TIME_ZONE } from "@/features/events"

const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  timeZone: EVENT_TIME_ZONE,
})

function ordinal(day: number): string {
  const lastTwo = day % 100
  if (lastTwo >= 11 && lastTwo <= 13) return `${day}th`
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th"
  return `${day}${suffix}`
}

/** "October 31st": the dashboard's day headings (Figma Admin Dashboard), on the organization's clock. */
export function formatDayHeading(iso: string): string {
  const parts = dayFormat.formatToParts(new Date(iso))
  const month = parts.find((part) => part.type === "month")?.value ?? ""
  const day = Number(parts.find((part) => part.type === "day")?.value)
  return `${month} ${ordinal(day)}`
}
