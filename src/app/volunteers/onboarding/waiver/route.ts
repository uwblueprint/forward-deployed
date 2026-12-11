import { getOrganizationWaiverUrl } from "@/features/settings"
import { signedLinkResponse } from "@/lib/file-route"

/**
 * Sends an applicant to their organization's blank waiver, to sign while
 * onboarding, after the membership check.
 */
export async function GET() {
  return signedLinkResponse(await getOrganizationWaiverUrl(), "This waiver isn't available.")
}
