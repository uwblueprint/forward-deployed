import { NextResponse } from "next/server"

import { getOrganizationWaiverUrl } from "@/features/settings"

/**
 * Sends an applicant to their organization's blank waiver, to sign while
 * onboarding. The wizard links here rather than at the file, so the link
 * never goes stale: each visit gets a fresh short-lived link, made after the
 * membership check.
 */
export async function GET() {
  const result = await getOrganizationWaiverUrl()

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    // Signed out, no organization, no waiver: all the same answer.
    return new NextResponse("This waiver isn't available.", { status: 404 })
  }

  return NextResponse.redirect(result.data)
}
