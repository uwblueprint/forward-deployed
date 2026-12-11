import { NextResponse } from "next/server"

import { getOrganizationWaiverUrl } from "@/features/settings"
import { signedLinkResponse } from "@/lib/file-route"
import { getSession } from "@/lib/supabase/session"
import { getUserRole } from "@/lib/user-role"

const UNAVAILABLE = "This waiver isn't available."

/** Sends an admin to the organization's blank waiver. */
export async function GET() {
  const { user } = await getSession()
  if (!user || (await getUserRole(user)) !== "admin") {
    return new NextResponse(UNAVAILABLE, { status: 404 })
  }
  return signedLinkResponse(await getOrganizationWaiverUrl(), UNAVAILABLE)
}
