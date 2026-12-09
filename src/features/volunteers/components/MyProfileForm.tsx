"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { z } from "zod"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { updateMyOnboardingDetailsAction, updateUserNameAction } from "../api/actions"
import type { MyProfile } from "../api/myProfile"
import { availabilitySchema, personalDetailsSchema, userNameSchema } from "../schemas/volunteerSchema"

type FieldErrors = Partial<Record<string, string[]>>

const detailsSchema = personalDetailsSchema.extend(availabilitySchema.shape)

type Name = { firstName: string; lastName: string }
type Details = NonNullable<MyProfile["details"]>

function sameName(a: Name, b: Name) {
  return a.firstName.trim() === b.firstName.trim() && a.lastName.trim() === b.lastName.trim()
}

// Availability is a set: the order the cells were clicked in doesn't matter.
function slots(details: Details) {
  return details.availability.map((slot) => `${slot.weekday}:${slot.shift}`).sort().join(",")
}

function sameDetails(a: Details, b: Details | null) {
  return (
    b !== null && a.phone.trim() === b.phone.trim() && a.location.trim() === b.location.trim() && slots(a) === slots(b)
  )
}

const SESSION_EXPIRED = "Your session has expired. Sign in again to save."
const SAVE_FAILED = "Couldn't save your profile. Try again."

/**
 * Figma Settings, "Personal information": a volunteer's own name, phone,
 * location and weekly availability. The email is shown but can't be changed here.
 */
export function MyProfileForm({ profile }: { profile: MyProfile }) {
  const router = useRouter()
  const [name, setName] = useState({ firstName: profile.firstName, lastName: profile.lastName })
  const [details, setDetails] = useState(profile.details)
  // What the server last had, so a save only sends the part that changed.
  const [stored, setStored] = useState({ name, details })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState("")
  const [saving, setSaving] = useState(false)
  // A ref, not the saving state: two quick submits both run before a re-render.
  const inFlight = useRef(false)

  function editName(patch: Partial<typeof name>) {
    setName((current) => ({ ...current, ...patch }))
    setStatus("")
  }

  function editDetails(patch: Partial<NonNullable<typeof details>>) {
    setDetails((current) => (current ? { ...current, ...patch } : current))
    setStatus("")
  }

  function invalid(field: string) {
    return errors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {}
  }

  function fieldError(field: string) {
    const message = errors[field]?.[0]
    return message ? (
      <p id={`${field}-error`} role="alert" className="text-body-sm text-destructive">
        {message}
      </p>
    ) : null
  }

  async function save() {
    if (inFlight.current) return
    setStatus("")
    setFormError(null)

    // Each part is checked and sent only if it changed: fixing a typo in a name
    // never rewrites availability, and old details can't block a rename.
    const nameChanged = !sameName(name, stored.name)
    const detailsChanged = details !== null && !sameDetails(details, stored.details)
    if (!nameChanged && !detailsChanged) {
      setErrors({})
      setStatus("No changes to save.")
      return
    }

    const parsedName = nameChanged ? userNameSchema.safeParse(name) : null
    const parsedDetails = detailsChanged ? detailsSchema.safeParse(details) : null
    if (parsedName?.success === false || parsedDetails?.success === false) {
      setErrors({
        ...(parsedName?.success === false ? z.flattenError(parsedName.error).fieldErrors : {}),
        ...(parsedDetails?.success === false ? z.flattenError(parsedDetails.error).fieldErrors : {}),
      })
      return
    }

    setErrors({})
    setSaving(true)
    inFlight.current = true
    const fieldErrors: FieldErrors = {}
    const failed: string[] = []
    let sessionExpired = false
    let savedAny = false

    function note(part: string, error: { type: string; fieldErrors?: FieldErrors }) {
      if (error.type === "validation") Object.assign(fieldErrors, error.fieldErrors)
      else failed.push(part)
      if (error.type === "unauthenticated") sessionExpired = true
    }

    try {
      // One after the other, so what is reported is exactly what was saved.
      if (parsedName?.success) {
        const result = await updateUserNameAction(profile.userId, parsedName.data).catch(() => null)
        if (result?.ok) {
          savedAny = true
          setName(result.data)
          setStored((current) => ({ ...current, name: result.data }))
        } else note("name", result?.error ?? { type: "backend" })
      }
      if (parsedDetails?.success) {
        const result = await updateMyOnboardingDetailsAction(parsedDetails.data).catch(() => null)
        if (result?.ok) {
          savedAny = true
          setDetails(parsedDetails.data)
          setStored((current) => ({ ...current, details: parsedDetails.data }))
        } else note("phone, location and availability", result?.error ?? { type: "backend" })
      }

      setErrors(fieldErrors)
      const complete = failed.length === 0 && Object.keys(fieldErrors).length === 0
      if (complete) setStatus("Saved.")
      else if (sessionExpired) setFormError(SESSION_EXPIRED)
      else if (failed.length > 0) {
        setFormError(
          savedAny ? `Your ${failed.join(" and ")} couldn't be saved; the rest was. Try again.` : SAVE_FAILED
        )
      }
      // The page and the shell around it read the saved values again.
      if (savedAny) router.refresh()
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return (
    <form
      aria-label="Personal information"
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="firstName">First name</Label>
          <Input
            id="firstName"
            autoComplete="given-name"
            value={name.firstName}
            onChange={(event) => editName({ firstName: event.target.value })}
            {...invalid("firstName")}
          />
          {fieldError("firstName")}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="lastName">Last name</Label>
          <Input
            id="lastName"
            autoComplete="family-name"
            value={name.lastName}
            onChange={(event) => editName({ lastName: event.target.value })}
            {...invalid("lastName")}
          />
          {fieldError("lastName")}
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={profile.email} readOnly aria-describedby="email-help" className="bg-muted" />
          <p id="email-help" className="text-caption-md text-muted-foreground">
            Your email is how you sign in and can&apos;t be changed here.
          </p>
        </div>
        {details && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                value={details.phone}
                onChange={(event) => editDetails({ phone: event.target.value })}
                {...invalid("phone")}
              />
              {fieldError("phone")}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                value={details.location}
                onChange={(event) => editDetails({ location: event.target.value })}
                {...invalid("location")}
              />
              {fieldError("location")}
            </div>
          </>
        )}
      </div>

      {details && (
        <fieldset
          className="flex flex-col gap-2"
          aria-describedby={errors.availability ? "availability-error" : undefined}
        >
          <legend className="mb-2 text-body-sm font-medium">Weekly availability</legend>
          <AvailabilityGrid
            value={details.availability}
            onChange={(availability) => editDetails({ availability })}
          />
          {fieldError("availability")}
        </fieldset>
      )}

      {formError && (
        <p role="alert" className="text-body-sm text-destructive">
          {formError}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
        <p role="status" className="text-body-sm text-muted-foreground">
          {status}
        </p>
      </div>
    </form>
  )
}
