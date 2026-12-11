import { AvailabilityGrid } from "@/components/common/availability-grid"
import { ErrorMessage } from "@/components/common/forms"
import type { VolunteerAvailabilitySlot } from "@/lib/adapters"

export type FieldErrors = Partial<Record<string, string[]>>

/** Required-field marker, matching the frozen design's text/danger color. */
export function Required() {
  return (
    <span aria-hidden className="text-danger">
      *
    </span>
  )
}

/** For forms whose errors are keyed by field name: an input's aria props and its error line (`${name}-error`). */
export function errorsFor(errors: FieldErrors) {
  return {
    invalid: (name: string) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {}),
    error: (name: string) => <ErrorMessage id={`${name}-error`} message={errors[name]?.[0]} />,
  }
}

/** The weekly grid as a form group. Its error is tied to the group, so it's read again on return to it. */
export function AvailabilityFieldset({
  value,
  onChange,
  error,
}: {
  value: VolunteerAvailabilitySlot[]
  onChange: (value: VolunteerAvailabilitySlot[]) => void
  error?: string
}) {
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? "availability-error" : undefined}>
      <legend className="mb-2 text-body-sm font-medium">Weekly availability</legend>
      <AvailabilityGrid value={value} onChange={onChange} />
      <ErrorMessage id="availability-error" message={error} />
    </fieldset>
  )
}
