import { NextResponse } from "next/server"

import { getVolunteerEventDocumentUrl } from "@/features/events"

/**
 * Downloads a document staff attached to an event. The event page links here
 * rather than at the file, so the link never goes stale: each visit gets a
 * fresh short-lived link, and only after the access check (approved
 * volunteers who can see the event).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ eventId: string; documentId: string }> }
) {
  const { eventId, documentId } = await params
  const result = await getVolunteerEventDocumentUrl(eventId, documentId)

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    // Signed out, not approved, another organization, no such file: all the same answer.
    return new NextResponse("This document isn't available.", { status: 404 })
  }

  return NextResponse.redirect(result.data)
}
