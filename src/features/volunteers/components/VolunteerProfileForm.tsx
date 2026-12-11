"use client"

import { useRef, useState } from "react"
import { z } from "zod"

import { ErrorMessage } from "@/components/common/forms"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { updateVolunteerProfileAction } from "../api/actions"
import { volunteerProfileUpdateSchema, type VolunteerProfileUpdate } from "../schemas/volunteerSchema"
import { toggleValue } from "../utils/volunteerFilters"
import { AvailabilityFieldset, errorsFor, type FieldErrors } from "./formFields"

export type VolunteerProfileFormValues = VolunteerProfileUpdate

type VolunteerProfileFormProps = {
  volunteerId: string
  initialValues: VolunteerProfileFormValues
  /** The organization's skill list. Staff can still type others. */
  skillOptions: string[]
  onSaved: () => void
  onCancel: () => void
}

type TextFieldName = Exclude<keyof VolunteerProfileFormValues, "availability" | "skills">

/** Staff edit a volunteer's phone, location, availability, skills, and emergency contact. */
export function VolunteerProfileForm({
  volunteerId,
  initialValues,
  skillOptions,
  onSaved,
  onCancel,
}: VolunteerProfileFormProps) {
  const [values, setValues] = useState(initialValues)
  const [newSkill, setNewSkill] = useState("")
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // A ref, not the saving state: two quick submits both run before a re-render.
  const inFlight = useRef(false)
  const { invalid, error } = errorsFor(errors)

  // The organization's list first, then anything this volunteer has that isn't on it.
  const allSkills = [...new Set([...skillOptions, ...values.skills])]

  function update(patch: Partial<VolunteerProfileFormValues>) {
    setValues((current) => ({ ...current, ...patch }))
  }

  function addSkill() {
    const skill = newSkill.trim()
    if (!skill) return
    if (!values.skills.includes(skill)) update({ skills: [...values.skills, skill] })
    setNewSkill("")
  }

  async function save() {
    if (inFlight.current) return
    const parsed = volunteerProfileUpdateSchema.safeParse(values)
    if (!parsed.success) {
      setErrors(z.flattenError(parsed.error).fieldErrors)
      return
    }

    setErrors({})
    setFormError(null)
    setSaving(true)
    inFlight.current = true
    try {
      const result = await updateVolunteerProfileAction(volunteerId, parsed.data)
      if (result.ok) {
        onSaved()
        return
      }
      if (result.error.type === "validation") {
        setErrors(result.error.fieldErrors)
      } else if (result.error.type === "not-found") {
        setFormError("This volunteer isn't in your organization anymore.")
      } else if (result.error.type === "unauthenticated") {
        setFormError("Your session has expired. Sign in again to save.")
      } else {
        setFormError("Couldn't save the profile. Try again.")
      }
    } catch {
      setFormError("Couldn't save the profile. Try again.")
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  const textField = (name: TextFieldName, label: string, type?: "tel") => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        type={type}
        value={values[name]}
        onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
        {...invalid(name)}
      />
      {error(name)}
    </div>
  )

  return (
    <form
      aria-label="Edit profile"
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {textField("phone", "Phone", "tel")}
        {textField("location", "Location")}
      </div>

      <AvailabilityFieldset
        value={values.availability}
        onChange={(availability) => update({ availability })}
        error={errors.availability?.[0]}
      />

      <fieldset className="flex flex-col gap-2" aria-describedby={errors.skills ? "skills-error" : undefined}>
        <legend className="mb-2 text-body-sm font-medium">Skills</legend>
        <div className="flex flex-wrap gap-3">
          {allSkills.map((skill) => (
            <label key={skill} className="flex items-center gap-1.5 text-body-sm">
              <input
                type="checkbox"
                checked={values.skills.includes(skill)}
                onChange={() => update({ skills: toggleValue(values.skills, skill) })}
              />
              {skill}
            </label>
          ))}
        </div>
        <div className="flex max-w-sm gap-2">
          <Input
            aria-label="Add a skill"
            placeholder="Add a skill"
            value={newSkill}
            onChange={(event) => setNewSkill(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                addSkill()
              }
            }}
          />
          <Button type="button" variant="outline" onClick={addSkill}>
            Add
          </Button>
        </div>
        {error("skills")}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-body-sm font-medium">Emergency contact</legend>
        {textField("emergencyContactName", "Contact name")}
        {textField("emergencyContactPhone", "Contact phone", "tel")}
        {textField("emergencyContactRelationship", "Relationship")}
      </fieldset>

      <ErrorMessage message={formError} />

      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
