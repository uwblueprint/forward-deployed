"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition, type FormEvent } from "react"

import { ErrorMessage } from "@/components/common/forms"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

import { updateOrganizationSettingsAction } from "../api/actions"
import type { OrganizationSettings } from "../schemas/settingsSchema"
import { errorMessage, fieldErrorsOf } from "./formHelpers"
import { TextListEditor } from "./TextListEditor"

// What the fields hold: a cleared text value shows as "".
function formValues(organization: OrganizationSettings) {
  return {
    name: organization.name,
    defaultRejectionMessage: organization.defaultRejectionMessage ?? "",
    eventCategories: organization.eventCategories,
    skills: organization.skills,
    contactEmail: organization.contactEmail ?? "",
    estimatedReviewTime: organization.estimatedReviewTime ?? "",
    onboardingTagline: organization.onboardingTagline ?? "",
    autoAcceptApplications: organization.autoAcceptApplications ?? false,
  }
}

export function OrganizationSettingsForm({ organization }: { organization: OrganizationSettings }) {
  const router = useRouter()
  const [values, setValues] = useState(() => formValues(organization))
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [status, setStatus] = useState<{ kind: "saved" } | { kind: "error"; message: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const set = (change: Partial<typeof values>) => setValues((current) => ({ ...current, ...change }))

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus(null)
    startTransition(async () => {
      const result = await updateOrganizationSettingsAction(values)
      if (result.ok) {
        // Show what was saved: trimmed, and a blank message cleared.
        setValues(formValues(result.data))
        setFieldErrors({})
        setStatus({ kind: "saved" })
        router.refresh()
      } else {
        setFieldErrors(fieldErrorsOf(result.error))
        setStatus({ kind: "error", message: errorMessage(result.error) })
      }
    })
  }

  const error = (field: string) => fieldErrors[field]?.[0]
  // The field's help line (when it has one), then its error.
  const describedBy = (field: string, help = false) =>
    [help && `org-${field}-help`, error(field) && `org-${field}-error`].filter(Boolean).join(" ") || undefined

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="org-name">Organization name</Label>
        <Input
          id="org-name"
          className="max-w-md"
          value={values.name}
          onChange={(event) => set({ name: event.target.value })}
          disabled={pending}
          aria-invalid={error("name") ? true : undefined}
          aria-describedby={describedBy("name")}
        />
        <ErrorMessage id="org-name-error" message={error("name")} silent />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="org-contactEmail">Contact email</Label>
        <p id="org-contactEmail-help" className="text-body-sm text-muted-foreground">
          Applicants waiting for a decision get a Contact Us button that writes here. Leave it blank to hide the button.
        </p>
        <Input
          id="org-contactEmail"
          type="email"
          autoComplete="email"
          className="max-w-md"
          maxLength={320}
          value={values.contactEmail}
          onChange={(event) => set({ contactEmail: event.target.value })}
          disabled={pending}
          aria-invalid={error("contactEmail") ? true : undefined}
          aria-describedby={describedBy("contactEmail", true)}
        />
        <ErrorMessage id="org-contactEmail-error" message={error("contactEmail")} silent />
      </div>

      <fieldset className="flex flex-col gap-6">
        <legend className="mb-4 text-header-sm">Onboarding</legend>

        <div className="flex flex-col gap-2">
          <Label htmlFor="org-onboardingTagline">Tagline</Label>
          <p id="org-onboardingTagline-help" className="text-body-sm text-muted-foreground">
            Shown beside the onboarding steps. Leave it blank to use the built-in line.
          </p>
          <Textarea
            id="org-onboardingTagline"
            className="max-w-2xl"
            rows={2}
            maxLength={300}
            value={values.onboardingTagline}
            onChange={(event) => set({ onboardingTagline: event.target.value })}
            disabled={pending}
            aria-invalid={error("onboardingTagline") ? true : undefined}
            aria-describedby={describedBy("onboardingTagline", true)}
          />
          <ErrorMessage id="org-onboardingTagline-error" message={error("onboardingTagline")} silent />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="org-estimatedReviewTime">Estimated review time</Label>
          <p id="org-estimatedReviewTime-help" className="text-body-sm text-muted-foreground">
            Applicants see this while they wait, as you type it. Leave it blank to leave it out.
          </p>
          <Input
            id="org-estimatedReviewTime"
            className="max-w-xs"
            maxLength={50}
            placeholder="3-10 days"
            value={values.estimatedReviewTime}
            onChange={(event) => set({ estimatedReviewTime: event.target.value })}
            disabled={pending}
            aria-invalid={error("estimatedReviewTime") ? true : undefined}
            aria-describedby={describedBy("estimatedReviewTime", true)}
          />
          <ErrorMessage id="org-estimatedReviewTime-error" message={error("estimatedReviewTime")} silent />
        </div>

        <div className="flex flex-col gap-2">
          <Label className="font-medium">
            <Switch
              checked={values.autoAcceptApplications}
              onCheckedChange={(checked) => set({ autoAcceptApplications: checked })}
              disabled={pending}
              aria-describedby="org-autoAccept-help"
            />
            Accept applications automatically
          </Label>
          <p id="org-autoAccept-help" className="max-w-2xl text-body-sm text-muted-foreground">
            When this is on, someone applying for the first time is accepted the moment they submit and can sign up
            for events straight away. Nobody reviews their answers first. People you turned down before still wait
            for a review when they apply again.
          </p>
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="org-defaultRejectionMessage">Default rejection message</Label>
        <p id="org-defaultRejectionMessage-help" className="text-body-sm text-muted-foreground">
          Applicants see this when they&apos;re rejected without a written message. Leave it blank to show none.
        </p>
        <Textarea
          id="org-defaultRejectionMessage"
          className="max-w-2xl"
          rows={4}
          value={values.defaultRejectionMessage}
          onChange={(event) => set({ defaultRejectionMessage: event.target.value })}
          disabled={pending}
          aria-invalid={error("defaultRejectionMessage") ? true : undefined}
          aria-describedby={describedBy("defaultRejectionMessage", true)}
        />
        <ErrorMessage id="org-defaultRejectionMessage-error" message={error("defaultRejectionMessage")} silent />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="org-eventCategories">Event categories</Label>
        <p className="text-body-sm text-muted-foreground">Categories for grouping events.</p>
        <TextListEditor
          id="org-eventCategories"
          noun="category"
          plural="categories"
          values={values.eventCategories}
          onChange={(eventCategories) => set({ eventCategories })}
          disabled={pending}
          invalid={Boolean(error("eventCategories"))}
          describedBy={describedBy("eventCategories")}
        />
        <ErrorMessage id="org-eventCategories-error" message={error("eventCategories")} silent />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="org-skills">Skill options</Label>
        <p className="text-body-sm text-muted-foreground">Skills volunteers can choose from.</p>
        <TextListEditor
          id="org-skills"
          noun="skill"
          plural="skills"
          values={values.skills}
          onChange={(skills) => set({ skills })}
          disabled={pending}
          invalid={Boolean(error("skills"))}
          describedBy={describedBy("skills")}
        />
        <ErrorMessage id="org-skills-error" message={error("skills")} silent />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <p aria-live="polite" className="text-body-sm">
          {status?.kind === "saved" && <span className="text-muted-foreground">Saved.</span>}
          {status?.kind === "error" && <span className="text-danger">{status.message}</span>}
        </p>
      </div>
    </form>
  )
}
