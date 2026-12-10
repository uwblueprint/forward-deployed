"use client"

import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import { Trash2Icon } from "lucide-react"

import { clearAllDrafts } from "@/components/common/forms"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toast"

import { deleteMyAccountAction } from "../api/actions"
import type { DeleteAccountError } from "../api/deleteAccount"
import { DELETE_ACCOUNT_CONFIRMATION } from "../schemas/volunteerSettingsSchema"

export interface AccountSettingsProps {
  /** Admins and managers can't delete their own account, so they get a note instead of the button. */
  canDeleteAccount: boolean
}

const ERRORS: Record<DeleteAccountError["type"], string> = {
  unauthenticated: "Your session has expired. Sign in again to delete your account.",
  forbidden: "Admins and managers can't delete their own account.",
  validation: `Type ${DELETE_ACCOUNT_CONFIRMATION} to confirm.`,
  backend: "Couldn't delete your account. Try again.",
}

/**
 * Figma Settings "Account" tab (`976:31333`): "Delete account" with a red
 * "Delete" button. Deleting asks for the word DELETE first, then removes the
 * account for good, signs out and lands on the sign-in page.
 */
export function AccountSettings({ canDeleteAccount }: AccountSettingsProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const inputId = useId()
  const errorId = useId()

  const confirmed = typed.trim() === DELETE_ACCOUNT_CONFIRMATION

  function toggle(next: boolean) {
    if (deleting) return
    setOpen(next)
    setTyped("")
    setError(null)
  }

  async function remove() {
    if (!confirmed || deleting) return
    setDeleting(true)
    setError(null)
    const result = await deleteMyAccountAction(typed.trim()).catch(() => null)
    if (!result?.ok) {
      setError(ERRORS[result?.error.type ?? "backend"])
      setDeleting(false)
      return
    }
    clearAllDrafts()
    toast.success("Account deleted", { description: "Your account and volunteer profile have been removed." })
    router.replace("/login")
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
        <div className="flex flex-col gap-1">
          <p className="text-body-sm font-medium">Delete account</p>
          {!canDeleteAccount && (
            <p className="text-body-sm text-muted-foreground">
              Admins and managers can&apos;t delete their own account here.
            </p>
          )}
        </div>
        {canDeleteAccount && (
          <Button type="button" variant="destructive" className="justify-self-start" onClick={() => toggle(true)}>
            <Trash2Icon aria-hidden data-icon="inline-start" />
            Delete
          </Button>
        )}
      </div>

      <Dialog open={open} onOpenChange={toggle}>
        <DialogContent showCloseButton={false}>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              // The dialog renders in a portal, but React still bubbles this to the Settings form around it.
              event.stopPropagation()
              void remove()
            }}
          >
            <DialogHeader>
              <DialogTitle>Delete your account?</DialogTitle>
              <DialogDescription>
                This removes your account, your volunteer profile, your applications and your event sign-ups,
                including hours on past events, and signs you out. It can&apos;t be undone.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={inputId}>Type {DELETE_ACCOUNT_CONFIRMATION} to confirm</Label>
              <Input
                id={inputId}
                value={typed}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={deleting}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => {
                  setTyped(event.target.value)
                  setError(null)
                }}
              />
              {error && (
                <p id={errorId} role="alert" className="text-body-sm text-danger">
                  {error}
                </p>
              )}
            </div>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" disabled={deleting} />}>
                Keep account
              </DialogClose>
              <Button type="submit" variant="destructive" disabled={!confirmed || deleting}>
                {deleting ? "Deleting…" : "Delete account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
