import type { User } from "@supabase/supabase-js";
import { isStaffRole } from "@/lib/roles";
import { getUserRole } from "@/lib/user-role";

/**
 * Staff (admin/manager) go to the admin dashboard; everyone else goes to the
 * volunteer dashboard. Fail-closed: `getUserRole` returns null on errors or
 * unknown roles, which sends the user to /dashboard, never /admin/dashboard.
 */
export async function resolveRoleRedirect(user: User): Promise<string> {
  return isStaffRole(await getUserRole(user)) ? "/admin/dashboard" : "/dashboard";
}
