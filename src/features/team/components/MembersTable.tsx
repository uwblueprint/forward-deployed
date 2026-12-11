"use client"

import { useState, useTransition } from "react"

import { StatusChip } from "@/components/common/data-display"
import { ConfirmDialog } from "@/components/common/dialogs"
import { ErrorMessage } from "@/components/common/forms"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { AppRole } from "@/lib/adapters/types"

import { setUserRoleAction } from "../api/actions"
import type { TeamMember } from "../types"
import { setUserRoleErrorMessage } from "./errorMessages"
import { ROLE_LABELS, ROLES } from "./roles"

type MembersTableProps = {
  members: TeamMember[]
}

function memberName(member: TeamMember): string {
  return [member.firstName, member.lastName].filter(Boolean).join(" ") || member.email || "Unknown"
}

/** Members of the organization, with a per-row role control. */
export function MembersTable({ members }: MembersTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((member) => (
          <MemberRow key={member.id} member={member} />
        ))}
      </TableBody>
    </Table>
  )
}

type RowStatus = { kind: "success"; message: string } | { kind: "error"; message: string } | null

function MemberRow({ member }: { member: TeamMember }) {
  const name = memberName(member)
  // committedRole is the last role the server confirmed; value is what the
  // select shows, which can briefly lead committedRole while a change is
  // pending confirmation or in flight, then snaps back on cancel/failure.
  const [committedRole, setCommittedRole] = useState(member.role)
  const [value, setValue] = useState(member.role)
  const [pendingChange, setPendingChange] = useState<AppRole | null>(null)
  const [status, setStatus] = useState<RowStatus>(null)
  const [pending, startTransition] = useTransition()

  // Adjust state during render when member.role changes from outside (e.g. a
  // revalidated fetch), instead of an effect - this doesn't clear status, so
  // a just-shown "Role updated." message survives the resync.
  const [prevRole, setPrevRole] = useState(member.role)
  if (member.role !== prevRole) {
    setPrevRole(member.role)
    setCommittedRole(member.role)
    setValue(member.role)
  }

  function save(newRole: AppRole) {
    setStatus(null)
    setValue(newRole)
    startTransition(async () => {
      const result = await setUserRoleAction(member.id, newRole)
      if (result.ok) {
        setCommittedRole(newRole)
        setValue(newRole)
        setStatus({ kind: "success", message: "Role updated." })
        setPendingChange(null)
        return
      }
      setValue(committedRole)
      setStatus({
        kind: "error",
        message: result.reason === "validation" ? "Check the selected role." : setUserRoleErrorMessage(result.reason),
      })
    })
  }

  function onValueChange(next: AppRole | null) {
    if (next === null || next === committedRole) return
    const newRole = next
    setStatus(null)
    if (newRole === "admin" || committedRole === "admin") {
      setValue(newRole)
      setPendingChange(newRole)
    } else {
      save(newRole)
    }
  }

  function cancelPendingChange() {
    setValue(committedRole)
    setPendingChange(null)
    setStatus(null)
  }

  return (
    <TableRow>
      <TableCell>
        {name}
        {member.isCurrentUser && (
          <StatusChip tone="neutral" className="ml-2">
            You
          </StatusChip>
        )}
      </TableCell>
      <TableCell>{member.email}</TableCell>
      <TableCell>
        <div className="flex flex-col gap-1">
          <Select value={value} items={ROLE_LABELS} onValueChange={onValueChange} disabled={member.isCurrentUser || pending}>
            <SelectTrigger aria-label={`Role for ${name}`} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((role) => (
                <SelectItem key={role} value={role}>
                  {ROLE_LABELS[role]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!pendingChange && (
            <p aria-live="polite" className="text-body-sm">
              {status?.kind === "success" && <span className="text-muted-foreground">{status.message}</span>}
              {status?.kind === "error" && <span className="text-danger">{status.message}</span>}
            </p>
          )}
        </div>

        <ConfirmDialog
          open={pendingChange !== null}
          onOpenChange={(open) => {
            if (!open) cancelPendingChange()
          }}
          title={pendingChange === "admin" ? `Make ${name} an admin?` : `Remove ${name} as admin?`}
          description={
            pendingChange === "admin"
              ? `${name} will be able to manage the organization's settings and team.`
              : `${name} will become a ${pendingChange ? ROLE_LABELS[pendingChange] : ""}.`
          }
          cancelLabel="Cancel"
          confirmLabel={pending ? "Saving…" : "Confirm"}
          pending={pending}
          onConfirm={() => pendingChange && save(pendingChange)}
        >
          {status?.kind === "error" && <ErrorMessage message={status.message} />}
        </ConfirmDialog>
      </TableCell>
    </TableRow>
  )
}
