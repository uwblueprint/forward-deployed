import { NextResponse } from "next/server"

import { getRegistrationFileUrl } from "@/features/events"

/**
 * Downloads the file a volunteer uploaded as their answer to one sign-up
 * question. The path is read from the sign-up itself, never from the
 * request, and the link is fresh and short-lived.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; registrationId: string; questionId: string }> }
) {
  const { id, registrationId, questionId } = await params
  const result = await getRegistrationFileUrl(id, registrationId, questionId)

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    // Signed out, not staff, another organization, no such answer: all the same answer.
    return new NextResponse("This file isn't available.", { status: 404 })
  }

  return NextResponse.redirect(result.data)
}
