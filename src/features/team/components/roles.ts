import type { AppRole } from "@/lib/adapters/types"

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  manager: "Manager",
  volunteer: "Volunteer",
}

export const ROLES: AppRole[] = ["admin", "manager", "volunteer"]
