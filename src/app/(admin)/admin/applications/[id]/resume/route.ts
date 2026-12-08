import { NextResponse } from "next/server"

import { getApplicationResumeUrl } from "@/features/crm"

/**
 * Sends staff to the resume submitted with an application. The link in the
 * page points here rather than at the file, so it never goes stale: each
 * visit gets a fresh short-lived link, and only after the access check.
 */
export async function GET(_request: Request, { params }: RouteContext<"/admin/applications/[id]/resume">) {
  const { id } = await params
  const result = await getApplicationResumeUrl(id)

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    // Signed out, not staff, another organization, no resume: all the same answer.
    return new NextResponse("This resume isn't available.", { status: 404 })
  }

  return NextResponse.redirect(result.data)
}
