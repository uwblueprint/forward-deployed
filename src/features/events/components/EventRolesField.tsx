"use client"

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

/** One role row in the form. `spots` is the box's text; blank means no limit of its own. */
export type RoleDraft = {
  key: string
  /** Set for a role that's already saved. */
  id?: string
  name: string
  spots: string
  /** Registered volunteers in the role, for a saved one. */
  filled?: number
}

/** Why each role can't be saved, keyed by its row; empty when they all can. */
export function roleErrors(roles: RoleDraft[]): Record<string, string> {
  const errors: Record<string, string> = {}
  const seen = new Set<string>()
  for (const role of roles) {
    const name = role.name.trim()
    if (!name) errors[role.key] = "Enter the role's name"
    else if (name.length > 100) errors[role.key] = "Keep the role's name to 100 characters or fewer"
    else if (seen.has(name.toLowerCase())) errors[role.key] = "Each role can only appear once"
    else if (role.spots.trim() && !(/^\d+$/.test(role.spots.trim()) && Number(role.spots) >= 1)) {
      errors[role.key] = "Enter a whole number of spots of at least 1, or leave it blank"
    }
    seen.add(name.toLowerCase())
  }
  return errors
}

/** What the server takes for the roles, in order. */
export function rolesInput(roles: RoleDraft[]) {
  return roles.map((role) => ({
    ...(role.id ? { id: role.id } : {}),
    name: role.name.trim(),
    spots: role.spots.trim() ? Number(role.spots) : null,
  }))
}

export type EventRolesFieldProps = {
  roles: RoleDraft[]
  onChange: (roles: RoleDraft[]) => void
  /** Per-row messages from roleErrors. */
  errors?: Record<string, string>
  disabled?: boolean
}

let nextKey = 0
/** A key for a new row, unique on this page. */
export function newRowKey(prefix: string): string {
  nextKey += 1
  return `${prefix}-new-${nextKey}`
}

/**
 * Figma "Roles" (`1284:73644`). The frame draws a free-text box ("Have roles
 * to attend this event?"); roles are rows in the database (a volunteer signs
 * up for one, and one can have its own number of spots), so the same box
 * holds a list of rows: name, optional spots, reorder, remove.
 */
export function EventRolesField({ roles, onChange, errors = {}, disabled }: EventRolesFieldProps) {
  const id = useId()

  function update(index: number, change: Partial<RoleDraft>) {
    onChange(roles.map((role, at) => (at === index ? { ...role, ...change } : role)))
  }

  function move(index: number, offset: -1 | 1) {
    const next = [...roles]
    const [moved] = next.splice(index, 1)
    next.splice(index + offset, 0, moved)
    onChange(next)
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-body-sm text-foreground">Roles</legend>
      <div className="flex flex-col gap-3 rounded-lg border border-input bg-background p-3">
        {roles.length === 0 ? (
          <p className="text-body-md text-tertiary-foreground">Have roles to attend this event?</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {roles.map((role, index) => {
              const label = `Role ${index + 1}`
              const error = errors[role.key]
              const errorId = `${id}-${role.key}-error`
              return (
                <li key={role.key} className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label={`${label} name`}
                      placeholder="Role name, e.g. Greeter"
                      value={role.name}
                      maxLength={100}
                      disabled={disabled}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      className="min-w-40 flex-1"
                      onChange={(event) => update(index, { name: event.target.value })}
                    />
                    <Input
                      aria-label={`${label} spots`}
                      placeholder="Any number"
                      inputMode="numeric"
                      value={role.spots}
                      disabled={disabled}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      className="w-28"
                      onChange={(event) => update(index, { spots: event.target.value })}
                    />
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move ${label.toLowerCase()} up`}
                        disabled={disabled || index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUpIcon />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move ${label.toLowerCase()} down`}
                        disabled={disabled || index === roles.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDownIcon />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${role.name.trim() || label.toLowerCase()}`}
                        disabled={disabled}
                        className="text-danger"
                        onClick={() => onChange(roles.filter((_, at) => at !== index))}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  </div>
                  {role.filled ? (
                    <p className="text-caption-sm text-muted-foreground">
                      {role.filled === 1 ? "1 volunteer has" : `${role.filled} volunteers have`} this role. Removing it
                      keeps them registered, with no role.
                    </p>
                  ) : null}
                  {error && (
                    <p id={errorId} className="text-body-sm text-danger">
                      {error}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        )}
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || roles.length >= 50}
            onClick={() => onChange([...roles, { key: newRowKey("role"), name: "", spots: "" }])}
          >
            <PlusIcon aria-hidden data-icon="inline-start" />
            Add role
          </Button>
        </div>
      </div>
      <p className="text-caption-sm text-muted-foreground">
        Volunteers pick a role when they sign up. Leave spots blank for no limit beyond the event&apos;s capacity.
      </p>
    </fieldset>
  )
}
