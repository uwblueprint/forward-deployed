"use client"

import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

import { revokeInvitationAction } from "../api/actions"
import type { UnusedInvite } from "../types"
import { revokeInvitationErrorMessage } from "./errorMessages"
import { ROLE_LABELS } from "./roles"

export type InviteListProps = {
  invites: UnusedInvite[]
}

// Fixed locale and zone so server and client render the same text.
const dateFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "UTC" })

function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso))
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

type RowStatus = { kind: "error"; message: string } | null

function InviteRow({ invite }: { invite: UnusedInvite }) {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<RowStatus>(null)
  const [pending, startTransition] = useTransition()

  function revoke() {
    setStatus(null)
    startTransition(async () => {
      const result = await revokeInvitationAction(invite.id)
      if (result.ok) {
        setOpen(false)
        return
      }
      setStatus({
        kind: "error",
        message: result.reason === "validation" ? "Check the invite and try again." : revokeInvitationErrorMessage(result.reason),
      })
    })
  }

  return (
    <TableRow>
      <TableCell>{invite.email}</TableCell>
      <TableCell>{ROLE_LABELS[invite.role]}</TableCell>
      <TableCell>{formatDate(invite.createdAt)}</TableCell>
      <TableCell>
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next)
            if (!next) setStatus(null)
          }}
        >
          <DialogTrigger render={<Button type="button" variant="outline" size="sm" disabled={pending} />}>
            Revoke
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Revoke the invite to {invite.email}?</DialogTitle>
              <DialogDescription>They won&apos;t be able to use this invite link anymore.</DialogDescription>
            </DialogHeader>
            {status?.kind === "error" && (
              <p role="alert" className="text-body-sm text-danger">
                {status.message}
              </p>
            )}
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
              <Button type="button" variant="destructive" onClick={revoke} disabled={pending}>
                {pending ? "Revoking…" : "Revoke invite"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </TableCell>
    </TableRow>
  )
}
