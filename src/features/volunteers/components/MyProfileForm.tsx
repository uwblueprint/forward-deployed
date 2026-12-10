"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LockIcon, MailIcon, UserIcon } from "lucide-react"
import { z } from "zod"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import { Button } from "@/components/ui/button"
import { DialogClose, ModalBody, ModalFooter } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

import {
  prepareAvatarUploadAction,
  setMyAvatarAction,
  updateMyBioAction,
  updateMyNotificationPreferencesAction,
  updateMyOnboardingDetailsAction,
  updateUserNameAction,
} from "../api/actions"
import type { MyProfile } from "../api/myProfile"
import { availabilitySchema, personalDetailsSchema, userNameSchema } from "../schemas/volunteerSchema"
import {
  BIO_MAX_LENGTH,
  DEFAULT_NOTIFICATION_PREFERENCES,
  bioSchema,
  type NotificationPreferences,
} from "../schemas/volunteerSettingsSchema"
import { AccountSettings } from "./AccountSettings"
import { AvatarUpload } from "./AvatarUpload"
import { NotificationSettings } from "./NotificationSettings"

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

/** The errors with the avatar's set to `message`, or taken away. */
function withAvatarError(errors: FieldErrors, message: string | null = null): FieldErrors {
  const next = { ...errors }
  delete next.avatar
  return message ? { ...next, avatar: [message] } : next
}

function sameNotifications(a: NotificationPreferences, b: NotificationPreferences) {
  return a.email === b.email && a.text === b.text
}

const SESSION_EXPIRED = "Your session has expired. Sign in again to save."
const SAVE_FAILED = "Couldn't save your profile. Try again."

/** Fields on the Personal information tab, so a problem there brings that tab back into view. */
const PERSONAL_FIELDS = ["firstName", "lastName", "phone", "location", "availability", "bio", "avatar"]

type SettingsTab = "personal" | "notifications" | "account"

/** A new photo picked (with its preview), the photo taken away, or no change. */
type AvatarDraft = { file: File; preview: string } | "remove" | null

/** What the volunteer profile keeps beyond the details: none of it exists before onboarding. */
export interface MyProfileSettings {
  /** The saved avatar's public address. */
  avatarSrc: string | null
  bio: string | null
  notifications: NotificationPreferences
}

export interface MyProfileFormProps {
  profile: MyProfile
  /**
   * "modal" fills the Settings modal's body and footer (inside SettingsModal);
   * "page" is the standalone /profile page, a card with its own action bar.
   */
  variant?: "page" | "modal"
  /** Where "Contact support" writes to. Without one the link isn't shown: there is nobody to write to. */
  contactEmail?: string | null
  /** The avatar, bio and notification switches. Null (or left out) before onboarding: there is no profile to keep them on. */
  settings?: MyProfileSettings | null
  /** Whether the Account tab offers "Delete account": volunteers yes, admins and managers no. */
  canDeleteAccount?: boolean
}

/**
 * Figma Settings: a rail of setting tabs beside the open tab, then Cancel and
 * Save changes, which saves every tab's changes. "Personal information" holds
 * name, email, phone, location, a one-line bio, the avatar and our weekly
 * availability; "Email notifications" the reminder switches; "Account" the
 * "Delete account" button, which acts on its own (behind a confirmation).
 */
export function MyProfileForm({
  profile,
  variant = "page",
  contactEmail = null,
  settings = null,
  canDeleteAccount = false,
}: MyProfileFormProps) {
  const router = useRouter()
  const [tab, setTab] = useState<SettingsTab>("personal")
  const [name, setName] = useState({ firstName: profile.firstName, lastName: profile.lastName })
  const [details, setDetails] = useState(profile.details)
  const [bio, setBio] = useState(settings?.bio ?? "")
  const [notifications, setNotifications] = useState(settings?.notifications ?? DEFAULT_NOTIFICATION_PREFERENCES)
  const [avatarSrc, setAvatarSrc] = useState(settings?.avatarSrc ?? null)
  const [avatarDraft, setAvatarDraft] = useState<AvatarDraft>(null)
  // What the server last had, so a save only sends the part that changed.
  const [stored, setStored] = useState({ name, details, bio, notifications })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState("")
  const [saving, setSaving] = useState(false)
  // A ref, not the saving state: two quick submits both run before a re-render.
  const inFlight = useRef(false)
  // Every preview made for a picked photo, released when the form goes away.
  const previews = useRef<string[]>([])

  useEffect(() => {
    const made = previews.current
    return () => made.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const nameChanged = !sameName(name, stored.name)
  const detailsChanged = details !== null && !sameDetails(details, stored.details)
  const bioChanged = settings !== null && bio.trim() !== stored.bio.trim()
  const notificationsChanged = settings !== null && !sameNotifications(notifications, stored.notifications)
  const avatarChanged = settings !== null && avatarDraft !== null
  const changed = nameChanged || detailsChanged || bioChanged || notificationsChanged || avatarChanged
  const shownAvatar = avatarDraft === "remove" ? null : (avatarDraft?.preview ?? avatarSrc)
  const Heading = variant === "modal" ? "h3" : "h2"

  function editName(patch: Partial<typeof name>) {
    setName((current) => ({ ...current, ...patch }))
    setStatus("")
  }

  function editDetails(patch: Partial<NonNullable<typeof details>>) {
    setDetails((current) => (current ? { ...current, ...patch } : current))
    setStatus("")
  }

  function editBio(value: string) {
    setBio(value)
    setStatus("")
  }

  function editNotifications(value: NotificationPreferences) {
    setNotifications(value)
    setStatus("")
  }

  function pickAvatar(draft: AvatarDraft) {
    setAvatarDraft(draft)
    setErrors((current) => withAvatarError(current))
    setStatus("")
  }

  function showErrors(next: FieldErrors) {
    setErrors(next)
    if (PERSONAL_FIELDS.some((field) => next[field])) setTab("personal")
  }

  function reset() {
    setName(stored.name)
    setDetails(stored.details)
    setBio(stored.bio)
    setNotifications(stored.notifications)
    setAvatarDraft(null)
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
    if (!changed) {
      setErrors({})
      setStatus("No changes to save.")
      return
    }

    const parsedName = nameChanged ? userNameSchema.safeParse(name) : null
    const parsedDetails = detailsChanged ? detailsSchema.safeParse(details) : null
    const parsedBio = bioChanged ? bioSchema.safeParse(bio) : null
    if (parsedName?.success === false || parsedDetails?.success === false || parsedBio?.success === false) {
      showErrors({
        ...(parsedName?.success === false ? z.flattenError(parsedName.error).fieldErrors : {}),
        ...(parsedDetails?.success === false ? z.flattenError(parsedDetails.error).fieldErrors : {}),
        ...(parsedBio?.success === false ? { bio: parsedBio.error.issues.map((issue) => issue.message) } : {}),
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
      if (parsedBio?.success) {
        const result = await updateMyBioAction(parsedBio.data).catch(() => null)
        if (result?.ok) {
          savedAny = true
          const saved = result.data.bio ?? ""
          setBio(saved)
          setStored((current) => ({ ...current, bio: saved }))
        } else note("bio", result?.error ?? { type: "backend" })
      }
      if (avatarChanged) {
        const error = await saveAvatar(avatarDraft)
        if (error) note("avatar", error)
        else savedAny = true
      }
      if (notificationsChanged) {
        const result = await updateMyNotificationPreferencesAction(notifications).catch(() => null)
        if (result?.ok) {
          savedAny = true
          setStored((current) => ({ ...current, notifications: result.data }))
        } else note("notification settings", result?.error ?? { type: "backend" })
      }

      showErrors(fieldErrors)
      const complete = failed.length === 0 && Object.keys(fieldErrors).length === 0
      if (complete) toast.success("Changes saved", { description: "Your settings are up to date." })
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

  /**
   * Sends a picked photo (straight to storage, through a one-time upload the
   * server signs) and makes it the avatar, or takes the avatar away. Returns
   * the error, or null once saved.
   */
  async function saveAvatar(draft: AvatarDraft): Promise<{ type: string; fieldErrors?: FieldErrors } | null> {
    if (draft === null) return null
    const fallback = { type: "backend" }
    if (draft === "remove") {
      const result = await setMyAvatarAction(null).catch(() => null)
      if (!result?.ok) return result?.error ?? fallback
      setAvatarSrc(null)
      setAvatarDraft(null)
      return null
    }

    const { file, preview } = draft
    const slot = await prepareAvatarUploadAction({ type: file.type, size: file.size }).catch(() => null)
    if (!slot?.ok) return slot?.error ?? fallback
    const storage = createBrowserSupabaseClient().storage.from("avatars")
    const upload = await storage
      .uploadToSignedUrl(slot.data.path, slot.data.token, file, { contentType: file.type })
      .catch(() => ({ error: true }))
    if (upload.error) return fallback
    const result = await setMyAvatarAction(slot.data.path).catch(() => null)
    if (!result?.ok) {
      // Nothing points at it: best effort, so it doesn't linger.
      await storage.remove([slot.data.path]).catch(() => null)
      return result?.error ?? fallback
    }
    setAvatarSrc(preview)
    setAvatarDraft(null)
    return null
  }

  const onboardingNote = (what: string) => (
    <p className="rounded-lg border bg-muted px-4 py-3 text-body-sm">
      {what} when you{" "}
      <Link href="/volunteers/onboarding" className="font-medium text-brand underline underline-offset-4">
        finish your volunteer application
      </Link>
      .
    </p>
  )

  const tabTrigger = "rounded-md after:hidden data-active:bg-selected data-active:text-brand"

  const tabs = (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as SettingsTab)}
      orientation="vertical"
      className="min-h-full gap-0 max-md:flex-col"
    >
      <div className="border-border bg-muted p-2 max-md:border-b md:w-72 md:shrink-0 md:border-r">
        <TabsList variant="line" aria-label="Settings sections" className="w-full items-stretch p-0">
          <TabsTrigger value="personal" className={tabTrigger}>
            <UserIcon aria-hidden />
            Personal information
          </TabsTrigger>
          <TabsTrigger value="notifications" className={tabTrigger}>
            <MailIcon aria-hidden />
            Email notifications
          </TabsTrigger>
          <TabsTrigger value="account" className={tabTrigger}>
            <LockIcon aria-hidden />
            Account
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="personal" className="flex min-w-0 flex-col gap-6 p-4 sm:p-6">
        <Heading className="text-header-sm">Personal information</Heading>

        {details === null && onboardingNote("Phone, location, availability, a bio and an avatar are added")}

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
          {/* Not in Figma's Settings: the Impact card's "one-liner description" (Figma comment), edited here. */}
          {settings && (
            <Row
              label="Bio"
              htmlFor="bio"
              help={<span id="bio-help">One line about you, shown on your home page.</span>}
            >
              <Textarea
                id="bio"
                rows={2}
                value={bio}
                maxLength={BIO_MAX_LENGTH}
                className="min-h-16"
                onChange={(event) => editBio(event.target.value)}
                {...invalid("bio")}
                aria-describedby={errors.bio ? "bio-help bio-count bio-error" : "bio-help bio-count"}
              />
              <p id="bio-count" className="self-end text-caption-md text-muted-foreground">
                {bio.length}/{BIO_MAX_LENGTH}
              </p>
              {fieldError("bio")}
            </Row>
          )}
        </div>

        {settings && (
          <div className="border-t border-border pt-5">
            <Row label="Avatar" labelId="avatar-label">
              <div role="group" aria-labelledby="avatar-label">
                <AvatarUpload
                  name={`${name.firstName} ${name.lastName}`}
                  src={shownAvatar}
                  disabled={saving}
                  error={errors.avatar?.[0]}
                  onError={(message) => setErrors((current) => withAvatarError(current, message))}
                  onSelect={(file) => {
                    const preview = URL.createObjectURL(file)
                    previews.current.push(preview)
                    pickAvatar({ file, preview })
                  }}
                  onRemove={() => pickAvatar(avatarSrc ? "remove" : null)}
                />
              </div>
            </Row>
          </div>
        )}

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
      <TabsContent value="notifications" className="flex min-w-0 flex-col gap-6 p-4 sm:p-6">
        <Heading className="text-header-sm">Email notifications</Heading>
        {settings ? (
          <NotificationSettings value={notifications} onChange={editNotifications} disabled={saving} />
        ) : (
          onboardingNote("Reminder settings are added")
        )}
      </TabsContent>
      <TabsContent value="account" className="flex min-w-0 flex-col gap-6 p-4 sm:p-6">
        <Heading className="text-header-sm">Account</Heading>
        <AccountSettings canDeleteAccount={canDeleteAccount} />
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
          disabled={saving || !changed}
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
      aria-label="Settings"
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
