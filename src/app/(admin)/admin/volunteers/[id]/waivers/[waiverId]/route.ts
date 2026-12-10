import { NextResponse } from "next/server"

import { getSignedWaiverUrl } from "@/features/crm"

/**
 * Sends staff to a waiver a volunteer signed. Pages link here rather than at
 * the file, so a link never goes stale: each visit gets a fresh short-lived
 * link, and only after the access check.
 */
// Typed by hand: RouteContext only knows this route once Next regenerates its route types.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; waiverId: string }> }) {
  const { id, waiverId } = await params
  const result = await getSignedWaiverUrl(id, waiverId)

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    // Signed out, not staff, another organization, a missing file: all the same answer.
    return new NextResponse("This waiver isn't available.", { status: 404 })
  }

  return NextResponse.redirect(result.data)
}
