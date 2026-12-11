import { getVolunteerWaiverUrl } from "@/features/events"
import { signedLinkResponse } from "@/lib/file-route"

/** Downloads the blank waiver a volunteer signs for this event, from the sign-up form. */
export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params
  return signedLinkResponse(await getVolunteerWaiverUrl(eventId), "This waiver isn't available.")
}
