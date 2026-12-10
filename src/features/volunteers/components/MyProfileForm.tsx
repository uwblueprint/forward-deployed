"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { UserIcon } from "lucide-react"
import { z } from "zod"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import { Button } from "@/components/ui/button"
import { DialogClose, ModalBody, ModalFooter } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { cn } from "@/lib/utils"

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

export interface MyProfileFormProps {
  profile: MyProfile
  /**
   * "modal" fills the Settings modal's body and footer (inside SettingsModal);
   * "page" is the standalone /profile page, a card with its own action bar.
   */
  variant?: "page" | "modal"
  /** Where "Contact support" writes to. Without one the link isn't shown: there is nobody to write to. */
  contactEmail?: string | null
}

/**
 * Figma Settings: a rail of setting tabs beside the open tab, then Cancel and
 * Save changes. Only "Personal information" is built (name, email, phone,
 * location and our weekly availability); "Email notifications" and "Account"
 * need preferences and account deletion the backend doesn't have yet.
 */
export function MyProfileForm({ profile, variant = "page", contactEmail = null }: MyProfileFormProps) {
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

  const nameChanged = !sameName(name, stored.name)
  const detailsChanged = details !== null && !sameDetails(details, stored.details)
  const Heading = variant === "modal" ? "h3" : "h2"

  function editName(patch: Partial<typeof name>) {
    setName((current) => ({ ...current, ...patch }))
    setStatus("")
  }

  function editDetails(patch: Partial<NonNullable<typeof details>>) {
    setDetails((current) => (current ? { ...current, ...patch } : current))
    setStatus("")
  }

  function reset() {
    setName(stored.name)
    setDetails(stored.details)
    setErrors({})
    setFormError(null)
    setStatus("")
  }

  function invalid(field: string) {
    return errors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {}
  }

  function fieldError(field: string) {
    const message = errors[field]?.[0]
    return message ? (
      <p id={`${field}-error`} role="alert" className="text-body-sm text-danger">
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
      if (complete) toast.success("Changes saved", { description: "Your personal information is up to date." })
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

  const tabs = (
    // Figma's rail also has "Email notifications" and "Account"; they come back with their backend.
    <Tabs defaultValue="personal" orientation="vertical" className="min-h-full gap-0 max-md:flex-col">
      <div className="border-border bg-muted p-2 max-md:border-b md:w-72 md:shrink-0 md:border-r">
        <TabsList variant="line" aria-label="Settings sections" className="w-full items-stretch p-0">
          <TabsTrigger
            value="personal"
            className="rounded-md after:hidden data-active:bg-selected data-active:text-brand"
          >
            <UserIcon aria-hidden />
            Personal information
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="personal" className="flex min-w-0 flex-col gap-6 p-4 sm:p-6">
        <Heading className="text-header-sm">Personal information</Heading>

        {details === null && (
          <p className="rounded-lg border bg-muted px-4 py-3 text-body-sm">
            Phone, location and availability are added when you{" "}
            <Link href="/volunteers/onboarding" className="font-medium text-brand underline underline-offset-4">
              finish your volunteer application
            </Link>
            .
          </p>
        )}

        <div className="flex flex-col gap-5">
          <Row label="Full name" labelId="fullName-label">
            <div role="group" aria-labelledby="fullName-label" className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1.5">
                <Input
                  id="firstName"
                  aria-label="First name"
                  placeholder="First name"
                  autoComplete="given-name"
                  value={name.firstName}
                  onChange={(event) => editName({ firstName: event.target.value })}
                  {...invalid("firstName")}
                />
                {fieldError("firstName")}
              </div>
              <div className="flex flex-col gap-1.5">
                <Input
                  id="lastName"
                  aria-label="Last name"
                  placeholder="Last name"
                  autoComplete="family-name"
                  value={name.lastName}
                  onChange={(event) => editName({ lastName: event.target.value })}
                  {...invalid("lastName")}
                />
                {fieldError("lastName")}
              </div>
            </div>
          </Row>

          <Row
            label="Email"
            htmlFor="email"
            help={
              <span id="email-help">
                Your email is how you sign in, so it can&apos;t be changed here.
                {contactEmail && (
                  <>
                    {" "}
                    <a
                      href={`mailto:${contactEmail}`}
                      className="text-brand underline-offset-4 hover:underline focus-visible:underline"
                    >
                      Contact support
                    </a>{" "}
                    to request a change.
                  </>
                )}
              </span>
            }
          >
            {/* Read-only rather than disabled, so it can still be focused, read and copied. */}
            <Input
              id="email"
              type="email"
              value={profile.email}
              readOnly
              aria-describedby="email-help"
              className="border-disabled bg-disabled text-muted-foreground"
            />
          </Row>

          {details && (
            <>
              <Row label="Phone" htmlFor="phone">
                <Input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  value={details.phone}
                  onChange={(event) => editDetails({ phone: event.target.value })}
                  {...invalid("phone")}
                />
                {fieldError("phone")}
              </Row>
              {/* Figma's help text ("changes your default location for events") is left out: nothing uses it as a default. */}
              <Row label="Location" htmlFor="location">
                <Input
                  id="location"
                  autoComplete="address-level2"
                  value={details.location}
                  onChange={(event) => editDetails({ location: event.target.value })}
                  {...invalid("location")}
                />
                {fieldError("location")}
              </Row>
            </>
          )}
        </div>

        {/* Not in Figma's Settings; ours since onboarding, kept below a rule like Figma's avatar row. */}
        {details && (
          <div className="border-t border-border pt-5">
            <fieldset
              className="flex flex-col gap-2"
              aria-describedby={errors.availability ? "availability-error" : undefined}
            >
              <legend className="mb-2 text-body-sm font-medium">Weekly availability</legend>
              <AvailabilityGrid value={details.availability} onChange={(availability) => editDetails({ availability })} />
              {fieldError("availability")}
            </fieldset>
          </div>
        )}
      </TabsContent>
    </Tabs>
  )

  const actions = (
    <>
      <div className="flex min-w-0 flex-col gap-1 sm:mr-auto">
        {formError && (
          <p role="alert" className="text-body-sm text-danger">
            {formError}
          </p>
        )}
        <p role="status" className="text-body-sm text-muted-foreground">
          {status}
        </p>
      </div>
      {variant === "modal" ? (
        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
      ) : (
        // On the page there is nothing to close, so Cancel puts back what was saved.
        <Button
          type="button"
          variant="outline"
          disabled={saving || (!nameChanged && !detailsChanged)}
          onClick={reset}
        >
          Cancel
        </Button>
      )}
      <Button type="submit" disabled={saving}>
        {saving ? "Saving…" : "Save changes"}
      </Button>
    </>
  )

  return (
    <form
      aria-label="Personal information"
      noValidate
      className={cn(
        "flex flex-col",
        variant === "modal" ? "min-h-0 flex-1" : "overflow-clip rounded-xl border border-border bg-canvas"
      )}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      {variant === "modal" ? (
        <>
          <ModalBody className="p-0">{tabs}</ModalBody>
          <ModalFooter>{actions}</ModalFooter>
        </>
      ) : (
        <>
          {tabs}
          <div className="sticky bottom-0 flex flex-col-reverse gap-2.5 border-t border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-end">
            {actions}
          </div>
        </>
      )}
    </form>
  )
}

// Figma settings row: the label (and any help) on the left, the field on the right; stacked on a phone.
function Row({
  label,
  htmlFor,
  labelId,
  help,
  children,
}: {
  label: string
  htmlFor?: string
  labelId?: string
  help?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] sm:gap-6">
      <div className="flex flex-col gap-1">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className="font-medium">
            {label}
          </Label>
        ) : (
          <p id={labelId} className="text-body-sm font-medium">
            {label}
          </p>
        )}
        {help && <p className="max-w-80 text-caption-md text-muted-foreground">{help}</p>}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">{children}</div>
    </div>
  )
}
