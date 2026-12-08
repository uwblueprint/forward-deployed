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
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  // A ref, not the saving state: two quick submits both run before a re-render.
  const inFlight = useRef(false)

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
    setSaved(false)

    const parsedName = userNameSchema.safeParse(name)
    const parsedDetails = details ? detailsSchema.safeParse(details) : null
    if (!parsedName.success || (parsedDetails && !parsedDetails.success)) {
      setErrors({
        ...(parsedName.success ? {} : z.flattenError(parsedName.error).fieldErrors),
        ...(parsedDetails && !parsedDetails.success ? z.flattenError(parsedDetails.error).fieldErrors : {}),
      })
      return
    }

    setErrors({})
    setFormError(null)
    setSaving(true)
    inFlight.current = true
    try {
      const results = await Promise.all([
        updateUserNameAction(profile.userId, parsedName.data),
        parsedDetails ? updateMyOnboardingDetailsAction(parsedDetails.data) : null,
      ])
      const failure = results.find((result) => result && !result.ok)
      if (!failure || failure.ok) {
        setSaved(true)
        // The page and the shell around it read the name again.
        router.refresh()
        return
      }
      if (failure.error.type === "validation") setErrors(failure.error.fieldErrors)
      else setFormError(failure.error.type === "unauthenticated" ? SESSION_EXPIRED : SAVE_FAILED)
    } catch {
      setFormError(SAVE_FAILED)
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
            onChange={(event) => setName((current) => ({ ...current, firstName: event.target.value }))}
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
            onChange={(event) => setName((current) => ({ ...current, lastName: event.target.value }))}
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
                onChange={(event) => setDetails({ ...details, phone: event.target.value })}
                {...invalid("phone")}
              />
              {fieldError("phone")}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                value={details.location}
                onChange={(event) => setDetails({ ...details, location: event.target.value })}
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
            onChange={(availability) => setDetails({ ...details, availability })}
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
          {saved ? "Saved." : ""}
        </p>
      </div>
    </form>
  )
}
