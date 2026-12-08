import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export default function AdminEventsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Events</h1>
        <p className="text-sm text-muted-foreground">
          Upcoming and past events, schedules, and volunteer shifts.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Event management is coming soon</CardTitle>
          <CardDescription>
            Creating and managing events from here is coming soon. Volunteers
            can already browse and sign up for published events.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  )
}
