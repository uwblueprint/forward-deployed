import { cache } from "react"
import type { User } from "@supabase/supabase-js"

import { createServerSupabaseClient } from "@/lib/supabase/server"

export type Role = "admin" | "manager" | "volunteer"

const KNOWN_ROLES: readonly Role[] = ["admin", "manager", "volunteer"]

function isRole(value: unknown): value is Role {
  return typeof value === "string" && (KNOWN_ROLES as readonly string[]).includes(value)
}

/**
 * Reads the role from the user's membership in `public.memberships` (see
 * docs/role-model.md), deduplicated per request via React's `cache()` so
 * multiple role checks in the same request issue only one query. A user who
 * hasn't joined an organization yet is a volunteer. Fail-closed: a query
 * error or an unrecognized role value resolves to null. Never reads role from
 * `app_metadata`, `user_metadata`, or JWT claims.
 */
const resolveRoleById = cache(async (userId: string): Promise<Role | null> => {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.from("memberships").select("role").eq("user_id", userId).maybeSingle()

  if (error) return null
  if (!data) return "volunteer"
  return isRole(data.role) ? data.role : null
})

export const getUserRole = (user: User): Promise<Role | null> => resolveRoleById(user.id)
