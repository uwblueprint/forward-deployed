import { EVENT_TIME_ZONE } from "@/features/events"

const hourFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  hourCycle: "h23",
  timeZone: EVENT_TIME_ZONE,
})

// Boundaries in EVENT_TIME_ZONE, not the server's own clock: Morning < 12,
// Afternoon 12-16, Evening >= 17.
function timeOfDay(now: Date): "Morning" | "Afternoon" | "Evening" {
  const hour = Number(hourFormat.format(now))
  if (hour < 12) return "Morning"
  if (hour < 17) return "Afternoon"
  return "Evening"
}

/**
 * "Good Afternoon, Alex" - greeting whose time-of-day is always EVENT_TIME_ZONE's, not the server's.
 * Without a name it is just "Good Afternoon".
 */
export function getGreeting(name: string | null, now: Date = new Date()): string {
  return name ? `Good ${timeOfDay(now)}, ${name}` : `Good ${timeOfDay(now)}`
}
