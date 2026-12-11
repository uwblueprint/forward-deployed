import { getEventDocumentUrl } from "@/features/events"
import { signedLinkResponse } from "@/lib/file-route"

/** Sends staff to a document attached to an event, from the manage page. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; documentId: string }> }
) {
  const { id, documentId } = await params
  return signedLinkResponse(await getEventDocumentUrl(id, documentId), "This document isn't available.")
}
