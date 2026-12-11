import { getVolunteerEventDocumentUrl } from "@/features/events"
import { signedLinkResponse } from "@/lib/file-route"

/**
 * Downloads a document staff attached to an event, from the event page
 * (approved volunteers who can see the event).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ eventId: string; documentId: string }> }
) {
  const { eventId, documentId } = await params
  return signedLinkResponse(await getVolunteerEventDocumentUrl(eventId, documentId), "This document isn't available.")
}
