import { NextResponse } from "next/server"

import { getEventDocumentUrl } from "@/features/events"

/**
 * Sends staff to a document attached to an event. The manage page links here
 * rather than at the file, so the link never goes stale: each visit gets a
 * fresh short-lived link, and only after the access check.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; documentId: string }> }
) {
  const { id, documentId } = await params
  const result = await getEventDocumentUrl(id, documentId)

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    // Signed out, not staff, another organization, no such file: all the same answer.
    return new NextResponse("This document isn't available.", { status: 404 })
  }

  return NextResponse.redirect(result.data)
}
