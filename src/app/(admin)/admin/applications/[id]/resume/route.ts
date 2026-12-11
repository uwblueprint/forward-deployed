import { getApplicationResumeUrl } from "@/features/crm"
import { signedLinkResponse } from "@/lib/file-route"

/** Sends staff to the resume submitted with an application. */
export async function GET(_request: Request, { params }: RouteContext<"/admin/applications/[id]/resume">) {
  const { id } = await params
  return signedLinkResponse(await getApplicationResumeUrl(id), "This resume isn't available.")
}
