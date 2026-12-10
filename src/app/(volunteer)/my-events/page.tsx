import { redirect } from "next/navigation"

// Nothing renders here, so there is no navigation to validate: without this the
// dev server logs "Could not validate `instant`" on every visit (the redirect is
// the error that "prevented the target segment from rendering").
export const instant = false

/** The registrations now live in the Events page's second tab; old links and bookmarks land there. */
export default function MyEventsPage() {
  redirect("/events?tab=registered")
}
