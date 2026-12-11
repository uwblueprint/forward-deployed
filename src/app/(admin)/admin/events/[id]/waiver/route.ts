import { getEventWaiverUrl } from "@/features/events"
import { signedLinkResponse } from "@/lib/file-route"

/** Sends staff to the blank waiver attached to an event. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return signedLinkResponse(await getEventWaiverUrl(id), "This waiver isn't available.")
}
