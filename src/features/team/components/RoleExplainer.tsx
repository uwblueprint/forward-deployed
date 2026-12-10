import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { AppRole } from "@/lib/adapters/types"

import { ROLE_LABELS, ROLES } from "./roles"

// TODO(FOR-107): Placeholder copy - swap for the final wording once design
// has it. Keep this generic; don't invent specific permissions here.
export const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  admin: "Admins can manage the organization's settings and team, including inviting people and changing roles.",
  manager: "Managers can oversee day-to-day volunteer activity and operations.",
  volunteer: "Volunteers can access their own profile, events, and sign-up information.",
}

/** What each role can do, in plain language. */
export function RoleExplainer() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Roles</CardTitle>
        <CardDescription>What each role can do.</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-3">
          {ROLES.map((role) => (
            <div key={role} className="flex flex-col gap-0.5">
              <dt className="text-body-sm font-medium">{ROLE_LABELS[role]}</dt>
              <dd className="text-body-sm text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  )
}
