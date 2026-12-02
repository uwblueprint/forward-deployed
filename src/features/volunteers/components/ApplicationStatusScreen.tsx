import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

import type { ApplicationStatus } from "../api/applicationStatus"

export interface ApplicationStatusScreenProps {
  status: ApplicationStatus
}

const TIME_ZONE = "America/Toronto"
const dateFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: TIME_ZONE })

function formatDate(iso: string) {
  return dateFormat.format(new Date(iso))
}

/**
 * What a volunteer sees after submitting an application - matches the
 * frozen onboarding design's three outcomes (FOR-105). There's no editing
 * from here: the wizard only ever runs once per application, and a
 * rejection's `applicantMessage` is already fully resolved by the database
 * (see getApplicationStatus's doc comment) - this just displays it.
 */
export function ApplicationStatusScreen({ status }: ApplicationStatusScreenProps) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-6 py-16 text-center">
      {status.status === "pending" && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">Your Application is in Review</h1>
          <p className="text-muted-foreground">We&apos;re actively reviewing your application.</p>
          <Card className="w-full">
            <CardContent className="flex justify-center gap-8 text-sm">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">Submitted on</span>
                <span className="font-medium">{formatDate(status.submittedAt)}</span>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {status.status === "approved" && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">You&apos;re in!</h1>
          <p className="text-muted-foreground">Welcome aboard - time to sign up for your first event.</p>
          <Link href="/dashboard" className={buttonVariants({ variant: "default" })}>
            Go to Dashboard
          </Link>
        </>
      )}

      {status.status === "rejected" && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">Your Application Wasn&apos;t Successful</h1>
          {status.applicantMessage && <p className="text-muted-foreground">{status.applicantMessage}</p>}
        </>
      )}
    </div>
  )
}
