import { Alert, AlertDescription } from "@/components/ui/alert"

/** Why the last action failed, as a destructive alert; nothing without a message. */
export function ErrorAlert({ message }: { message: string | null | undefined }) {
  if (!message) return null
  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}
