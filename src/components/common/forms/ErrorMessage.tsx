import { Alert, AlertDescription } from "@/components/ui/alert"
import { cn } from "@/lib/utils"

type ErrorMessageProps = {
  message: string | null | undefined
  id?: string
  /** In the destructive alert box instead of a red line. */
  boxed?: boolean
  /** Not announced when it appears: for a field's error that its input points at with aria-describedby. */
  silent?: boolean
  className?: string
}

/** Why something failed, announced as soon as it appears. Nothing without a message. */
export function ErrorMessage({ message, id, boxed, silent, className }: ErrorMessageProps) {
  if (!message) return null
  if (boxed) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    )
  }
  return (
    <p id={id} role={silent ? undefined : "alert"} className={cn("text-body-sm text-danger", className)}>
      {message}
    </p>
  )
}
