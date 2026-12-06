import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { requireRole } from "@/features/auth"
import { InviteForm, InviteList, MembersTable, RoleExplainer, listMembers, listUnusedInvites } from "@/features/team"

export async function TeamSettings() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole("admin")

  const [membersResult, invitesResult] = await Promise.all([listMembers(), listUnusedInvites()])

  if (!membersResult.ok) {
    console.error("Failed to load team members", membersResult.error)
    return (
      <Alert variant="destructive">
        <AlertTitle>Couldn&apos;t load the team</AlertTitle>
        <AlertDescription>Refresh the page to try again.</AlertDescription>
      </Alert>
    )
  }
  if (!invitesResult.ok) {
    console.error("Failed to load team invites", invitesResult.error)
    return (
      <Alert variant="destructive">
        <AlertTitle>Couldn&apos;t load the team</AlertTitle>
        <AlertDescription>Refresh the page to try again.</AlertDescription>
      </Alert>
    )
  }

  return (
    <>
      <RoleExplainer />

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>Everyone in your organization, and their role.</CardDescription>
        </CardHeader>
        <CardContent>
          <MembersTable members={membersResult.data} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Invites</CardTitle>
          <CardDescription>Invite someone by email, then share the link.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <InviteForm />
          <InviteList invites={invitesResult.data} />
        </CardContent>
      </Card>
    </>
  )
}
