"use client"

import { useState, useTransition } from "react"

import { ConfirmDialog } from "@/components/common/dialogs"
import { ErrorMessage } from "@/components/common/forms"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDate } from "@/lib/format"

import { revokeInvitationAction } from "../api/actions"
import type { UnusedInvite } from "../types"
import { revokeInvitationErrorMessage } from "./errorMessages"
import { ROLE_LABELS } from "./roles"

type InviteListProps = {
  invites: UnusedInvite[]
}

/** Invites that haven't been used yet, each revocable. */
export function InviteList({ invites }: InviteListProps) {
  if (invites.length === 0) {
    return <p className="text-body-sm text-muted-foreground">No pending invites.</p>
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Created</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invites.map((invite) => (
          <InviteRow key={invite.id} invite={invite} />
        ))}
      </TableBody>
    </Table>
  )
}

function InviteRow({ invite }: { invite: UnusedInvite }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function revoke() {
    setError(null)
    startTransition(async () => {
      const result = await revokeInvitationAction(invite.id)
      if (result.ok) {
        setOpen(false)
        return
      }
      setError(
        result.reason === "validation" ? "Check the invite and try again." : revokeInvitationErrorMessage(result.reason)
      )
    })
  }

  return (
    <TableRow>
      <TableCell>{invite.email}</TableCell>
      <TableCell>{ROLE_LABELS[invite.role]}</TableCell>
      <TableCell>{formatDate(invite.createdAt)}</TableCell>
      <TableCell>
        <ConfirmDialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next)
            if (!next) setError(null)
          }}
          trigger={
            <Button type="button" variant="outline" size="sm" disabled={pending}>
              Revoke
            </Button>
          }
          title={<>Revoke the invite to {invite.email}?</>}
          description="They won't be able to use this invite link anymore."
          cancelLabel="Cancel"
          confirmLabel={pending ? "Revoking…" : "Revoke invite"}
          confirmVariant="destructive"
          pending={pending}
          onConfirm={revoke}
        >
          <ErrorMessage message={error} />
        </ConfirmDialog>
      </TableCell>
    </TableRow>
  )
}
