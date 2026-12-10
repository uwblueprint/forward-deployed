import Link from "next/link"
import { ArrowUpRightIcon, InfoIcon } from "lucide-react"

import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert"
import { buttonVariants } from "@/components/ui/button"
import type { Enums } from "@/lib/supabase/database.types"

import { applicationLink, ineligibleMessage } from "./registrationMessages"

/**
 * Why a volunteer can't register for events yet, with the way forward: their
 * application, or "Apply Again" after a rejection (as on the rejection
 * screen). Renders nothing for an approved volunteer.
 */
export function EligibilityNotice({
  status,
  className,
}: {
  status: Enums<"volunteer_status"> | null
  className?: string
}) {
  const message = ineligibleMessage(status)
  const link = applicationLink(status)
  if (!message) return null

  return (
    // Present from the first paint, so not a live region.
    <Alert variant="info" role={undefined} className={className}>
      <InfoIcon aria-hidden />
      <AlertDescription className="text-current">{message}</AlertDescription>
      {link && (
        <AlertAction>
          <Link href={link.href} className={buttonVariants({ variant: "outline" })}>
            {link.label}
            <ArrowUpRightIcon aria-hidden />
          </Link>
        </AlertAction>
      )}
    </Alert>
  )
}
