import { NextResponse } from "next/server"

import { getVolunteerWaiverUrl } from "@/features/events"

/**
 * Downloads the blank waiver a volunteer signs for this event. The sign-up
 * form links here rather than at the file, so the link never goes stale: each
 * visit gets a fresh short-lived link, and only after the access check.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  const result = await getVolunteerWaiverUrl(eventId)

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    // Signed out, an event they can't see, no waiver: all the same answer.
    return new NextResponse("This waiver isn't available.", { status: 404 })
  }

  return NextResponse.redirect(result.data)
}
