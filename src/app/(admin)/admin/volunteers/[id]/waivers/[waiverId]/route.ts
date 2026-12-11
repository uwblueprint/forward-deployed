import { getSignedWaiverUrl } from "@/features/crm"
import { signedLinkResponse } from "@/lib/file-route"

/** Sends staff to a waiver a volunteer signed. */
// Typed by hand: RouteContext only knows this route once Next regenerates its route types.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; waiverId: string }> }) {
  const { id, waiverId } = await params
  return signedLinkResponse(await getSignedWaiverUrl(id, waiverId), "This waiver isn't available.")
}
