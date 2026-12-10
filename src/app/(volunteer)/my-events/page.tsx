import { redirect } from "next/navigation"

/** The registrations now live in the Events page's second tab; old links and bookmarks land there. */
export default function MyEventsPage() {
  redirect("/events?tab=registered")
}
