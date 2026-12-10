"use client"

import { useId, useState, useTransition, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { AppRole } from "@/lib/adapters/types"

import { createInvitationAction } from "../api/actions"
import { CopyableLink } from "./CopyableLink"
import { createInvitationErrorMessage, VALIDATION_FALLBACK_MESSAGE } from "./errorMessages"
import { ROLE_LABELS, ROLES } from "./roles"

type Status = { kind: "success"; link: string } | { kind: "error"; message: string } | null

/** Invites someone by email with a role, then shows the copyable link. */
export function InviteForm() {
  const idPrefix = useId()
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<AppRole>("volunteer")
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [status, setStatus] = useState<Status>(null)
  const [pending, startTransition] = useTransition()

  const emailError = fieldErrors.email?.[0]

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFieldErrors({})
    setStatus(null)
    startTransition(async () => {
      const result = await createInvitationAction(email, role)
      if (result.ok) {
        setStatus({ kind: "success", link: `${window.location.origin}${result.invitePath}` })
        setEmail("")
        return
      }
      if (result.reason === "validation") {
        setFieldErrors(result.fieldErrors)
        if (!result.fieldErrors.email?.length) {
          setStatus({ kind: "error", message: VALIDATION_FALLBACK_MESSAGE })
        }
        return
      }
      setStatus({ kind: "error", message: createInvitationErrorMessage(result.reason) })
    })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${idPrefix}-email`}>Email</Label>
          <Input
            id={`${idPrefix}-email`}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={pending}
            className="min-w-64"
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? `${idPrefix}-email-error` : undefined}
          />
          {emailError && (
            <p id={`${idPrefix}-email-error`} className="text-body-sm text-danger">
              {emailError}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor={`${idPrefix}-role`}>Role</Label>
          <Select
            value={role}
            items={ROLE_LABELS}
            onValueChange={(value) => {
              if (value) setRole(value)
            }}
            disabled={pending}
          >
            <SelectTrigger id={`${idPrefix}-role`} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create invite link"}
        </Button>
      </div>

      {status?.kind === "error" && (
        <p role="alert" className="text-body-sm text-danger">
          {status.message}
        </p>
      )}
      {status?.kind === "success" && <CopyableLink link={status.link} label="Invite link" />}
    </form>
  )
}
