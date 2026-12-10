import { NextResponse } from "next/server"

import { getEventWaiverUrl } from "@/features/events"

/**
 * Sends staff to the blank waiver attached to an event, through a fresh
 * short-lived link created after the access check.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const result = await getEventWaiverUrl(id)

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    // Signed out, not staff, another organization, no waiver: all the same answer.
    return new NextResponse("This waiver isn't available.", { status: 404 })
  }

  return NextResponse.redirect(result.data)
}
