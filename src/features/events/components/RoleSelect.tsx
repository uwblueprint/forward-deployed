"use client"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

import { setRegistrationRoleAction } from "../api/actions"
import type { EventRoleSummary } from "../api/eventResources"
import { isRoleFull } from "../utils/roleFill"
import { useSavedChoice } from "../hooks/useSavedChoice"
import { registrationReviewErrorMessage } from "./eventErrorMessages"

const NO_ROLE = "none"

export type RoleSelectProps = {
  registrationId: string
  /** Names the control: "Role for Morgan Chen". */
  volunteerName: string
  roleId: string | null
  roles: EventRoleSummary[]
  disabled?: boolean
  onError: (message: string | null) => void
}

/**
 * A sign-up's role on the roster, which staff can change. A full role is
 * offered only to whoever already holds it; the database refuses the rest
 * ("This role is full") if it fills up meanwhile.
 */
export function RoleSelect({ registrationId, volunteerName, roleId, roles, disabled, onError }: RoleSelectProps) {
  const current = roleId ?? NO_ROLE
  const { shown, saving, choose } = useSavedChoice(current, onError, async (next) => {
    const result = await setRegistrationRoleAction(registrationId, next === NO_ROLE ? null : next)
    return result.ok ? null : registrationReviewErrorMessage(result.error)
  })

  const items: Record<string, string> = { [NO_ROLE]: "No role" }
  for (const role of roles) items[role.id] = role.name

  return (
    <Select
      value={shown}
      items={items}
      disabled={disabled || saving}
      onValueChange={(value) => {
        if (typeof value === "string") choose(value)
      }}
    >
      <SelectTrigger size="sm" aria-label={`Role for ${volunteerName}`} className="w-full max-w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_ROLE}>No role</SelectItem>
        {roles.map((role) => {
          const full = isRoleFull(role) && role.id !== current
          return (
            <SelectItem key={role.id} value={role.id} disabled={full}>
              {full ? `${role.name} (full)` : role.name}
            </SelectItem>
          )
        })}
      </SelectContent>
    </Select>
  )
}
