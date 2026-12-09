import { redirect } from "next/navigation"
import { Suspense } from "react"

import { resolveRoleRedirect } from "@/features/auth"
import { getCurrentUser } from "@/lib/supabase/require-user"

/**
 * There is no landing page: the root sends a signed-in person to their own
 * home (staff to the admin dashboard, volunteers to theirs) and everyone else
 * to sign in. Reads cookies, so it sits behind <Suspense>.
 */
async function GoHome(): Promise<never> {
  const user = await getCurrentUser()
  redirect(user ? await resolveRoleRedirect(user) : "/login")
}

export default function Home() {
  return (
    <Suspense>
      <GoHome />
    </Suspense>
  )
}
