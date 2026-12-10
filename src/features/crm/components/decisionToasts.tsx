"use client"

import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"

import { toast } from "@/components/ui/toast"

const ACCEPTED_TOAST_ID = "volunteer-accepted"

/** The directory with this volunteer's profile open in the flyout. */
export function volunteerProfileHref(volunteerId: string): string {
  return `/admin/volunteers?volunteer=${encodeURIComponent(volunteerId)}`
}

/** Figma "Toast": "Volunteer accepted!" with "Click to view profile ⟶". */
export function showAcceptedToast(volunteerIds: string[]) {
  if (volunteerIds.length === 0) return
  if (volunteerIds.length > 1) {
    toast.success(`${volunteerIds.length} volunteers accepted!`, { id: ACCEPTED_TOAST_ID })
    return
  }
  toast.success("Volunteer accepted!", {
    id: ACCEPTED_TOAST_ID,
    description: (
      <Link
        href={volunteerProfileHref(volunteerIds[0])}
        onClick={() => toast.dismiss(ACCEPTED_TOAST_ID)}
        className="inline-flex items-center gap-1.5 rounded-sm text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Click to view profile
        <ArrowRightIcon aria-hidden className="size-4" />
      </Link>
    ),
  })
}

/** Figma draws no toast for a rejection; this one only confirms it went through. */
export function showRejectedToast(count: number) {
  if (count === 0) return
  toast({ title: count === 1 ? "Volunteer rejected" : `${count} volunteers rejected` })
}
