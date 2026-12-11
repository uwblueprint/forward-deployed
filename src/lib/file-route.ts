import { NextResponse } from "next/server"

import type { Result } from "@/lib/result"
import { BACKEND_ERROR_MESSAGE } from "@/lib/server-errors"

/**
 * A file route's answer when its server function refused: 500 when the
 * backend failed, otherwise the same 404 whatever the reason (signed out, not
 * allowed, another organization, no such file), so the answer gives nothing away.
 */
export function unavailableResponse(error: { type: string }, message: string): NextResponse {
  return error.type === "backend"
    ? new NextResponse(BACKEND_ERROR_MESSAGE, { status: 500 })
    : new NextResponse(message, { status: 404 })
}

/**
 * Sends the visitor on to a file. Pages link to a route that calls this
 * rather than to the file, so a link never goes stale: each visit gets a fresh
 * short-lived link, made after the access check.
 */
export function signedLinkResponse(result: Result<string, { type: string }>, unavailable: string): NextResponse {
  return result.ok ? NextResponse.redirect(result.data) : unavailableResponse(result.error, unavailable)
}
