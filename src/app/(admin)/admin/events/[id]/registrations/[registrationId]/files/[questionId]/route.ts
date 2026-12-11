import { getRegistrationFileUrl } from "@/features/events"
import { signedLinkResponse } from "@/lib/file-route"

/**
 * Downloads the file a volunteer uploaded as their answer to one sign-up
 * question. The path is read from the sign-up itself, never from the request.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; registrationId: string; questionId: string }> }
) {
  const { id, registrationId, questionId } = await params
  return signedLinkResponse(await getRegistrationFileUrl(id, registrationId, questionId), "This file isn't available.")
}
