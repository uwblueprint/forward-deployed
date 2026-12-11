import { getSession } from "@/lib/supabase/session"
import type { Result } from "@/lib/result"
import { getUserRole } from "@/lib/user-role"

export type TeamError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "backend"; message: string }

export type TeamResult<T> = Result<T, TeamError>

/** Every Team query is admin-only, even though RLS also lets managers read these tables. */
export async function adminSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (role !== "admin") return { ok: false as const, error: { type: "forbidden" as const } }

  return { ok: true as const, supabase, userId: user.id }
}
