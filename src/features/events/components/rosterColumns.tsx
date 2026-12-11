import { EllipsisIcon } from "lucide-react"

import type { DataTableColumnDef } from "@/components/common/data-table"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

import type { EventRegistration } from "../api/eventRegistrations"
import type { EventRoleSummary } from "../api/eventResources"
import { nameOfRegistration, RegistrationStatusChip } from "./RegistrationDetailsDialog"
import { RoleSelect } from "./RoleSelect"

// Columns the manage page's roster tables (Volunteers, Pending Review, Attendance) share.

type Column = DataTableColumnDef<EventRegistration>
type Status = EventRegistration["status"]

const emailOf = (registration: EventRegistration) => registration.volunteer?.user?.email ?? "—"

export const nameSortColumn: Column = { id: "name", header: "Name", accessorFn: nameOfRegistration }

/** The name opens the sign-up, with a status chip unless the sign-up is `usual` for the tab. */
export function nameColumn(onOpen: (registration: EventRegistration) => void, usual: Status, requiresApproval?: boolean): Column {
  return {
    ...nameSortColumn,
    cell: ({ row }) => (
      <span className="flex flex-wrap items-center gap-2 whitespace-normal">
        {/* The row opens it too; this is its keyboard and screen-reader way in. */}
        <button
          type="button"
          onClick={() => onOpen(row.original)}
          className="rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {nameOfRegistration(row.original)}
        </button>
        {row.original.status !== usual && (
          <RegistrationStatusChip registration={row.original} requiresApproval={requiresApproval} />
        )}
      </span>
    ),
  }
}

export const emailColumn: Column = {
  id: "email",
  header: "Email",
  accessorFn: emailOf,
  // Long addresses may wrap, so the table fits its card and the row menu stays in view.
  cell: ({ row }) => <span className="whitespace-normal wrap-anywhere">{emailOf(row.original)}</span>,
}

/** Each sign-up's role name, or null for none. */
export function roleNameLookup(roles: EventRoleSummary[]) {
  const names = new Map(roles.map((role) => [role.id, role.name]))
  return (registration: EventRegistration) => (registration.role_id ? (names.get(registration.role_id) ?? null) : null)
}

/** The role, which staff can change while the sign-up is `editable`; no column when the event has no roles. */
export function roleColumns(
  roles: EventRoleSummary[],
  roleNameOf: (registration: EventRegistration) => string | null,
  editable: Status,
  onError: (message: string | null) => void
): Column[] {
  if (roles.length === 0) return []
  return [
    {
      id: "role",
      header: "Role",
      accessorFn: (r) => roleNameOf(r) ?? "No role",
      cell: ({ row }) => (
        // The menu renders in a portal, but its clicks still bubble to the row in React.
        <div onClick={(clickEvent) => clickEvent.stopPropagation()}>
          <RoleSelect
            registrationId={row.original.id}
            volunteerName={nameOfRegistration(row.original)}
            roleId={row.original.role_id}
            roles={roles}
            disabled={row.original.status !== editable}
            onError={onError}
          />
        </div>
      ),
    },
  ]
}

/** The row's actions menu, holding `items`. */
export function actionsColumn(items: (registration: EventRegistration) => React.ReactNode): Column {
  return {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    enableGlobalFilter: false,
    cell: ({ row }) => (
      // The items render in a portal, but their clicks still bubble to the row in React;
      // stop them here so choosing one doesn't also open the row.
      <div className="flex justify-end" onClick={(clickEvent) => clickEvent.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Actions for ${nameOfRegistration(row.original)}`}
              />
            }
          >
            <EllipsisIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-48">
            {items(row.original)}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    ),
  }
}
