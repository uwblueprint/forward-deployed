"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

import { setRegistrationRoleAction } from "../api/actions"
import type { EventRoleSummary } from "../api/eventResources"
import { isRoleFull } from "../utils/roleFill"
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
  const router = useRouter()
  const [saving, startSaving] = useTransition()
  const current = roleId ?? NO_ROLE

  // Shows the choice at once; follows the server again once the refreshed row arrives.
  const [shown, setShown] = useState(current)
  const [synced, setSynced] = useState(current)
  if (current !== synced) {
    setSynced(current)
    setShown(current)
  }

  const items: Record<string, string> = { [NO_ROLE]: "No role" }
  for (const role of roles) items[role.id] = role.name

  function choose(next: string) {
    if (next === shown) return
    onError(null)
    setShown(next)
    startSaving(async () => {
      const result = await setRegistrationRoleAction(registrationId, next === NO_ROLE ? null : next)
      if (!result.ok) {
        setShown(current)
        onError(registrationReviewErrorMessage(result.error))
      }
      router.refresh()
    })
  }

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
