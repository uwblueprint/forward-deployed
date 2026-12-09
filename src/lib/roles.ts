/** The roles that run the organization. Volunteers are everyone else. */
export const STAFF_ROLES = ["admin", "manager"] as const

export type StaffRole = (typeof STAFF_ROLES)[number]

export function isStaffRole(role: string | null | undefined): role is StaffRole {
  return STAFF_ROLES.some((staffRole) => staffRole === role)
}
