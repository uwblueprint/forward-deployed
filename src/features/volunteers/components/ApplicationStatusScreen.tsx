"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect } from "react"
import confetti from "canvas-confetti"
import { ArrowUpRightIcon, MailIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { DISPLAY_TIME_ZONE } from "@/lib/format"

import type { ApplicationStatus } from "../api/applicationStatus"

export interface ApplicationStatusScreenProps {
  status: ApplicationStatus
  /** Where "Contact Us" writes to. The button is left out when there's no address. */
  contactEmail?: string | null
  /** The applicant's own address, where the decision email goes. */
  email?: string | null
  /** The organization the volunteer applied to. */
  organizationName?: string | null
  /** The organization's "Estimated review time", as typed (e.g. "3-10 days"). Left out when unset. */
  estimatedReviewTime?: string | null
  /** The organization's onboarding photo, shown desaturated in place of the built-in one. */
  imageUrl?: string | null
}

/** Opens the wizard again for a rejected volunteer - see the onboarding page. */
const REAPPLY_HREF = "/volunteers/onboarding?reapply=1"

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: DISPLAY_TIME_ZONE,
})

/** "29-10-2026", as drawn in 563:15707. */
function formatDate(iso: string) {
  const parts = Object.fromEntries(dateFormat.formatToParts(new Date(iso)).map((part) => [part.type, part.value]))
  return `${parts.day}-${parts.month}-${parts.year}`
}

const BUTTON_CLASS = buttonVariants({ size: "lg", className: "w-fit" })

/**
 * Fires once per outcome, from the bottom of the screen (note 607:8645; generic
 * colours). Later visits show the same screen without it, as in 563:15779.
 */
function useCelebrationConfetti(key: string | null) {
  useEffect(() => {
    if (!key) return
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, "1")
    } catch {
      // Storage can be blocked; celebrating again is the lesser harm.
    }
    confetti({
      particleCount: 120,
      spread: 90,
      startVelocity: 55,
      origin: { x: 0.5, y: 1 },
    })
  }, [key])
}

/**
 * What a volunteer sees after submitting an application - Figma frames
 * "Desktop - 13/14" (in review, 563:15707 / 563:15779) and "Desktop - 15"
 * (approved, 563:15841): a flat canvas, the team photo on the left and the
 * outcome on the right. The rejected state has no frame and follows the same
 * layout. There's no editing from here: an application is never changed once
 * submitted, and a rejection's `applicantMessage` is already fully resolved by
 * the database (see getApplicationStatus's doc comment) - this just displays
 * it. A rejected volunteer can apply again, which is a new application
 * (docs/role-model.md).
 */
export function ApplicationStatusScreen({
  status,
  contactEmail = null,
  email = null,
  organizationName = null,
  estimatedReviewTime = null,
  imageUrl = null,
}: ApplicationStatusScreenProps) {
  const celebrate = status.status === "pending" || status.status === "approved"
  useCelebrationConfetti(celebrate ? `application-celebrated:${status.id}:${status.status}` : null)

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6 sm:p-14">
      <div className="flex w-full max-w-[1054px] flex-col items-center justify-center gap-16 lg:flex-row">
        {/* Cropped as drawn: the photo is larger than its 574x550 frame and offset up and left. */}
        <div className="relative hidden h-[550px] w-[574px] shrink-0 overflow-hidden rounded-3xl bg-muted lg:block">
          {imageUrl ? (
            // The organisation's one photo, desaturated as on the wizard's panel. A storage URL, so a plain img.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="size-full object-cover grayscale" />
          ) : (
            <Image
              src="/onboarding/status-photo.jpg"
              alt=""
              width={867}
              height={577}
              priority
              className="absolute top-[-20px] left-[-96px] h-[577px] w-[867px] max-w-none"
            />
          )}
        </div>

        <div className="flex w-full max-w-[415px] flex-col gap-12">
          <div className="flex flex-col gap-6">
            <Image src="/onboarding/status-logo.png" alt="Blueprint" width={132} height={30} priority />

            {status.status === "pending" && (
              <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-2">
                  <h1 className="text-header-lg">Your Application is in Review</h1>
                  <p className="text-body-sm text-muted-foreground">
                    We&apos;re actively reviewing your application.
                    <br />
                    {email ? (
                      <>
                        Expect an email soon to{" "}
                        <a href={`mailto:${email}`} className="break-all text-brand hover:underline">
                          {email}
                        </a>
                      </>
                    ) : (
                      "We'll email you once a decision is made."
                    )}
                  </p>
                </div>
                <dl className="flex flex-wrap gap-x-14 gap-y-4 rounded-xl border border-border bg-background px-6 py-4">
                  {/* "A pre-set number given by the organization" (note 607:8561); left out until it sets one. */}
                  {estimatedReviewTime && (
                    <div className="flex flex-col gap-1">
                      <dt className="text-body-sm whitespace-nowrap text-muted-foreground">Estimated review time</dt>
                      <dd className="text-header-md wrap-anywhere">{estimatedReviewTime}</dd>
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <dt className="text-body-sm whitespace-nowrap text-muted-foreground">You submitted on</dt>
                    <dd className="text-header-md whitespace-nowrap">{formatDate(status.submittedAt)}</dd>
                  </div>
                </dl>
              </div>
            )}

            {status.status === "approved" && (
              <div className="flex flex-col gap-2">
                <h1 className="text-header-lg">You&apos;re in!</h1>
                <p className="text-body-sm text-muted-foreground">
                  {organizationName
                    ? `Volunteer for your first event with ${organizationName}.`
                    : "Volunteer for your first event."}
                </p>
              </div>
            )}

            {status.status === "rejected" && (
              <div className="flex flex-col gap-2">
                <h1 className="text-header-lg">Your Application Wasn&apos;t Successful</h1>
                {status.applicantMessage && (
                  <p className="text-body-sm text-muted-foreground">{status.applicantMessage}</p>
                )}
              </div>
            )}
          </div>

          {status.status === "pending" && contactEmail && (
            <a href={`mailto:${contactEmail}`} className={BUTTON_CLASS}>
              <MailIcon />
              Contact Us
            </a>
          )}

          {status.status === "approved" && (
            <Link href="/dashboard" className={BUTTON_CLASS}>
              Go to Dashboard
              <ArrowUpRightIcon />
            </Link>
          )}

          {status.status === "rejected" && (
            <Link href={REAPPLY_HREF} className={BUTTON_CLASS}>
              Apply Again
              <ArrowUpRightIcon />
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
