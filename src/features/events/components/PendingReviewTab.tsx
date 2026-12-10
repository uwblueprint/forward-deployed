"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckIcon, EllipsisIcon, XIcon } from "lucide-react"
import { useMemo, useState, useTransition } from "react"

import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import type { Event } from "@/lib/adapters/types"

import { reviewRegistrationsAction } from "../api/actions"
import type { EventRegistration } from "../api/eventRegistrations"
import type { EventRoleSummary } from "../api/eventResources"
import type { ReviewDecision } from "../api/registrationReview"
import { formatEventDateTime } from "../utils/formatStaffEvent"
import { reviewFailureMessage, reviewQueueLabel } from "../utils/reviewQueue"
import { registrationReviewErrorMessage } from "./eventErrorMessages"
import { nameOfRegistration, RegistrationStatusChip } from "./RegistrationDetailsDialog"
import { ReviewRegistrationDialog } from "./ReviewRegistrationDialog"
import { RoleSelect } from "./RoleSelect"
import { RosterFilters, type RosterFilterOption } from "./RosterFilters"

type QueueFilter = "pending" | "rejected"

const emailOf = (registration: EventRegistration) => registration.volunteer?.user?.email ?? "—"

export type PendingReviewTabProps = {
  event: Event
  /** The whole roster; the tab shows the sign-ups waiting (and, through Filters, the rejected ones). */
  registrations: EventRegistration[]
  roles: EventRoleSummary[]
  /** Send Blast and Add Volunteer, as on the other roster tabs. */
  toolbar?: React.ReactNode
  /** Shows (or clears, with null) a message above the tabs. */
  onError: (message: string | null) => void
}

/**
 * Figma "Pending Review" (`1551:30585`, rows ticked `1437:5891`, review
 * dialog `1598:13889`): the sign-ups waiting for staff, oldest first, with
 * Accept and Reject per row, for ticked rows, and in the review dialog.
 * Waiting for review and the waitlist are one queue; each row is called
 * "Pending review" when the event requires approval, "Waitlist" otherwise.
 * Accepting gives a spot, so it can fail for a full event or role; those
 * stay waiting and are named with the reason.
 */
export function PendingReviewTab({ event, registrations, roles, toolbar, onError }: PendingReviewTabProps) {
  const router = useRouter()
  const [filter, setFilter] = useState<QueueFilter[]>(["pending"])
  const [reviewing, setReviewing] = useState<EventRegistration | null>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [busy, startBusy] = useTransition()

  const queue = reviewQueueLabel(event)
  const requiresApproval = event.requires_approval
  const canAccept = event.status === "published"
  const roleNames = useMemo(() => new Map(roles.map((role) => [role.id, role.name])), [roles])
  const roleNameOf = (registration: EventRegistration) =>
    registration.role_id ? (roleNames.get(registration.role_id) ?? null) : null

  const waiting = useMemo(() => registrations.filter((r) => r.status === "pending"), [registrations])
  const rejected = useMemo(() => registrations.filter((r) => r.status === "rejected"), [registrations])
  const rows = useMemo(
    () => registrations.filter((r) => (r.status === "pending" || r.status === "rejected") && filter.includes(r.status)),
    [registrations, filter]
  )
  const filterOptions: RosterFilterOption<QueueFilter>[] = [
    { value: "pending", label: queue },
    { value: "rejected", label: "Rejected" },
  ]

  function decide(selected: EventRegistration[], decision: ReviewDecision, inDialog: boolean, done?: () => void) {
    onError(null)
    setDialogError(null)
    const report = inDialog ? setDialogError : onError
    startBusy(async () => {
      const result = await reviewRegistrationsAction(
        event.id,
        selected.map((r) => r.id),
        decision
      )
      if (!result.ok) {
        report(registrationReviewErrorMessage(result.error))
        router.refresh()
        return
      }
      const { reviewed, failed } = result.data
      if (reviewed.length > 0) {
        const verb = decision === "accept" ? "Accepted" : "Rejected"
        const who =
          reviewed.length === 1
            ? nameOfRegistration(selected.find((r) => r.id === reviewed[0]) ?? selected[0])
            : `${reviewed.length} volunteers`
        toast.success(`${verb} ${who}.`)
      }
      if (failed.length > 0) {
        report(
          reviewFailureMessage(
            decision,
            selected.length,
            failed.map(({ id, reason }) => {
              const registration = selected.find((r) => r.id === id)
              return {
                reason,
                name: registration ? nameOfRegistration(registration) : "A volunteer",
                roleName: registration ? roleNameOf(registration) : null,
              }
            })
          )
        )
      } else {
        done?.()
      }
      router.refresh()
    })
  }

  const columns: DataTableColumnDef<EventRegistration>[] = [
    {
      id: "name",
      header: "Name",
      accessorFn: nameOfRegistration,
      cell: ({ row }) => (
        <span className="flex flex-wrap items-center gap-2 whitespace-normal">
          {/* The row opens the review too; this is its keyboard and screen-reader way in. */}
          <button
            type="button"
            onClick={() => setReviewing(row.original)}
            className="rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {nameOfRegistration(row.original)}
          </button>
          {row.original.status !== "pending" && <RegistrationStatusChip registration={row.original} />}
        </span>
      ),
    },
    {
      id: "email",
      header: "Email",
      accessorFn: emailOf,
      // Long addresses may wrap, so the table fits its card and the row menu stays in view.
      cell: ({ row }) => <span className="whitespace-normal wrap-anywhere">{emailOf(row.original)}</span>,
    },
    {
      id: "applied",
      header: "Date Applied",
      accessorFn: (r) => r.created_at,
      enableGlobalFilter: false,
      cell: ({ row }) => <span className="whitespace-normal">{formatEventDateTime(row.original.created_at)}</span>,
    },
    ...(roles.length > 0
      ? [
          {
            id: "role",
            header: "Role",
            accessorFn: (r: EventRegistration) => roleNameOf(r) ?? "No role",
            cell: ({ row }: { row: { original: EventRegistration } }) => (
              // The menu renders in a portal, but its clicks still bubble to the row in React.
              <div onClick={(clickEvent) => clickEvent.stopPropagation()}>
                <RoleSelect
                  registrationId={row.original.id}
                  volunteerName={nameOfRegistration(row.original)}
                  roleId={row.original.role_id}
                  roles={roles}
                  disabled={row.original.status !== "pending"}
                  onError={onError}
                />
              </div>
            ),
          } satisfies DataTableColumnDef<EventRegistration>,
        ]
      : []),
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      enableGlobalFilter: false,
      cell: ({ row }) => {
        const registration = row.original
        const name = nameOfRegistration(registration)
        const pending = registration.status === "pending"
        return (
          <div className="flex justify-end" onClick={(clickEvent) => clickEvent.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button type="button" variant="ghost" size="icon" aria-label={`Actions for ${name}`} />}
              >
                <EllipsisIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-48">
                <DropdownMenuItem onClick={() => setReviewing(registration)}>
                  {pending ? "Review registration" : "View registration"}
                </DropdownMenuItem>
                {pending && canAccept && (
                  <DropdownMenuItem disabled={busy} onClick={() => decide([registration], "accept", false)}>
                    Accept
                  </DropdownMenuItem>
                )}
                {pending && (
                  <DropdownMenuItem variant="destructive" disabled={busy} onClick={() => decide([registration], "reject", false)}>
                    Reject
                  </DropdownMenuItem>
                )}
                {registration.volunteer && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem render={<Link href={`/admin/volunteers/${registration.volunteer.id}`} />}>
                      View profile
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      },
    },
  ]

  const intro = requiresApproval
    ? "This event requires approval, so every sign-up waits here until you accept or reject it."
    : "Once this event is full, new sign-ups wait here. Accept them as spots open."
  const closedNote =
    event.status === "draft"
      ? "Publish this event to accept anyone."
      : event.status !== "published"
        ? `This event is ${event.status}, so no one can be accepted.`
        : null

  return (
    <div className="flex flex-col gap-4">
      {(event.requires_approval || event.waitlist_enabled) && (
        <p className="text-body-sm text-muted-foreground">{intro}</p>
      )}
      {closedNote && waiting.length > 0 && <p className="text-body-sm text-muted-foreground">{closedNote}</p>}

      {waiting.length === 0 && rejected.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-body-sm text-muted-foreground">
            {queue === "Waitlist" ? "No one is on the waitlist." : "No one is waiting for review."}
          </p>
          {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
        </div>
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          initialSorting={[{ id: "applied", desc: false }]}
          searchPlaceholder="Search volunteers..."
          itemNoun="sign-ups"
          filters={<RosterFilters label="Sign-ups" options={filterOptions} selected={filter} onChange={setFilter} />}
          toolbar={toolbar}
          onRowClick={setReviewing}
          rowSelection={{
            getRowId: (r) => r.id,
            getRowLabel: nameOfRegistration,
            canSelectRow: (r) => r.status === "pending",
            bulkActions: (selected, clear) => (
              <>
                {canAccept && (
                  <Button
                    type="button"
                    variant="success"
                    size="sm"
                    disabled={busy}
                    onClick={() => decide(selected, "accept", false, clear)}
                  >
                    <CheckIcon aria-hidden data-icon="inline-start" />
                    Accept
                  </Button>
                )}
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={busy}
                  onClick={() => decide(selected, "reject", false, clear)}
                >
                  <XIcon aria-hidden data-icon="inline-start" />
                  Reject
                </Button>
              </>
            ),
          }}
        />
      )}

      {reviewing && (
        <ReviewRegistrationDialog
          registration={reviewing}
          requiresApproval={requiresApproval}
          roleName={roles.length > 0 ? roleNameOf(reviewing) : undefined}
          canAccept={canAccept}
          busy={busy}
          error={dialogError}
          onDecision={(decision) =>
            decide([reviewing], decision, true, () => {
              setReviewing(null)
            })
          }
          onClose={() => {
            setReviewing(null)
            setDialogError(null)
          }}
        />
      )}
    </div>
  )
}
