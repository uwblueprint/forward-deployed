"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect } from "react"
import confetti from "canvas-confetti"
import { ArrowUpRightIcon, MailIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"

import type { ApplicationStatus } from "../api/applicationStatus"

export interface ApplicationStatusScreenProps {
  status: ApplicationStatus
  /** Where "Contact Us" writes to. The button is left out when there's no address. */
  contactEmail?: string | null
}

/** Opens the wizard again for a rejected volunteer - see the onboarding page. */
const REAPPLY_HREF = "/volunteers/onboarding?reapply=1"

const TIME_ZONE = "America/Toronto"
const dateFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: TIME_ZONE })

function formatDate(iso: string) {
  return dateFormat.format(new Date(iso))
}

const BUTTON_CLASS = buttonVariants({ variant: "default", className: "h-10 w-fit gap-2 rounded-md px-4" })

/** Fires once on mount for the pending and approved states (not rejected), from the bottom of the screen - generic colours/styles, per the Figma design comment on these screens. */
function useCelebrationConfetti(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    confetti({
      particleCount: 120,
      spread: 90,
      startVelocity: 55,
      origin: { x: 0.5, y: 1 },
    })
  }, [enabled])
}

/**
 * What a volunteer sees after submitting an application - matches the
 * frozen onboarding design's three outcomes (FOR-105). This screen has its
 * own full-page layout (a centered canvas with the team photo), not
 * OnboardingLayout's wizard sidebar - see Figma frames "Desktop - 13"
 * (pending), "Desktop - 15" (approved). There's no editing from here: an
 * application is never changed once submitted, and a rejection's
 * `applicantMessage` is already fully resolved by the database (see
 * getApplicationStatus's doc comment) - this just displays it. A rejected
 * volunteer can apply again, which is a new application (docs/role-model.md).
 */
export function ApplicationStatusScreen({ status, contactEmail = null }: ApplicationStatusScreenProps) {
  useCelebrationConfetti(status.status === "pending" || status.status === "approved")

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#e7e5e4] p-4">
      <div className="flex min-h-[calc(100vh-2rem)] w-full flex-col items-center justify-center gap-16 overflow-hidden rounded-2xl bg-[#f5f5f4] p-14 lg:flex-row">
        <div className="relative hidden h-[550px] w-[574px] shrink-0 overflow-hidden rounded-2xl border-r border-[#d6d3d1] bg-primary lg:block">
          <Image src="/onboarding/status-photo.jpg" alt="" fill sizes="574px" className="object-cover" priority />
        </div>

        <div className="flex w-full max-w-[415px] flex-col gap-12">
          <Image src="/onboarding/status-logo.png" alt="Blueprint" width={132} height={30} priority />

          <div className="flex flex-col gap-8">
            {status.status === "pending" && (
              <>
                <div className="flex flex-col gap-2">
                  <h1 className="text-header-lg">Your Application is in Review</h1>
                  <p className="text-body-md text-muted-foreground">
                    We&apos;re actively reviewing your application. We&apos;ll email you once a decision is made.
                  </p>
                </div>
                <div className="flex w-full gap-14 rounded-md border border-[#e7e5e4] bg-[#fafaf9] px-6 py-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-body-sm text-muted-foreground">Estimated review time</span>
                    <span className="text-header-md">3-10 days</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-body-sm text-muted-foreground">You submitted on</span>
                    <span className="text-header-md">{formatDate(status.submittedAt)}</span>
                  </div>
                </div>
                {contactEmail && (
                  <a href={`mailto:${contactEmail}`} className={BUTTON_CLASS}>
                    <MailIcon className="size-4" />
                    Contact Us
                  </a>
                )}
              </>
            )}

            {status.status === "approved" && (
              <>
                <div className="flex flex-col gap-2">
                  <h1 className="text-header-lg">You&apos;re in!</h1>
                  <p className="text-body-md text-muted-foreground">Volunteer for your first event with Blueprint.</p>
                </div>
                <Link href="/dashboard" className={BUTTON_CLASS}>
                  Go to Dashboard
                  <ArrowUpRightIcon className="size-4" />
                </Link>
              </>
            )}

            {status.status === "rejected" && (
              <>
                <div className="flex flex-col gap-2">
                  <h1 className="text-header-lg">Your Application Wasn&apos;t Successful</h1>
                  {status.applicantMessage && (
                    <p className="text-body-md text-muted-foreground">{status.applicantMessage}</p>
                  )}
                </div>
                <Link href={REAPPLY_HREF} className={BUTTON_CLASS}>
                  Apply Again
                  <ArrowUpRightIcon className="size-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
