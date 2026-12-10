import { NextResponse } from "next/server"

import { getUserRole } from "@/features/auth"
import { getOrganizationWaiverUrl } from "@/features/settings"
import { getSession } from "@/lib/supabase/session"

/**
 * Sends an admin to the organization's blank waiver. Each visit gets a fresh
 * short-lived link, made after the access check, so a link on the page never
 * goes stale.
 */
export async function GET() {
  const { user } = await getSession()
  if (!user || (await getUserRole(user)) !== "admin") {
    return new NextResponse("This waiver isn't available.", { status: 404 })
  }

  const result = await getOrganizationWaiverUrl()
  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    return new NextResponse("This waiver isn't available.", { status: 404 })
  }
  return NextResponse.redirect(result.data)
}
