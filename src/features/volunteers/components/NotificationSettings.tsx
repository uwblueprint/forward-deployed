"use client"

import { useId } from "react"

import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

import type { NotificationPreferences } from "../schemas/volunteerSettingsSchema"

export interface NotificationSettingsProps {
  value: NotificationPreferences
  onChange: (value: NotificationPreferences) => void
  disabled?: boolean
}

const ROWS = [
  {
    key: "email",
    title: "Toggle email notifications?",
    description: "Receive email reminders for your registered events.",
  },
  {
    key: "text",
    title: "Toggle text notifications?",
    // Figma repeats the email line here; texts are what this switch is about.
    description: "Receive text reminders for your registered events.",
  },
] as const satisfies { key: keyof NotificationPreferences; title: string; description: string }[]

/**
 * Figma Settings "Email notifications" tab (`976:31140`): one switch for email
 * reminders and one for texts, saved with the form's "Save changes" in
 * volunteers.notification_preferences.
 */
export function NotificationSettings({ value, onChange, disabled }: NotificationSettingsProps) {
  const id = useId()

  return (
    <div className="flex flex-col gap-5">
      {ROWS.map((row) => {
        const on = value[row.key]
        return (
          <div key={row.key} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
            <div className="flex flex-col gap-1">
              <p id={`${id}-${row.key}-title`} className="text-body-sm font-medium">
                {row.title}
              </p>
              <p id={`${id}-${row.key}-description`} className="text-body-sm text-muted-foreground">
                {row.description}
              </p>
            </div>
            <Label className="gap-2 font-normal">
              <Switch
                checked={on}
                disabled={disabled}
                aria-labelledby={`${id}-${row.key}-title`}
                aria-describedby={`${id}-${row.key}-description`}
                onCheckedChange={(checked) => onChange({ ...value, [row.key]: checked })}
              />
              <span aria-hidden>{on ? "Notifications on" : "Notifications off"}</span>
            </Label>
          </div>
        )
      })}
      {/* Nothing sends reminders yet (no email or text provider): say so rather than promise them. */}
      <p className="rounded-lg border bg-muted px-4 py-3 text-body-sm">
        Reminders aren&apos;t sent yet. Your choices are saved for when they start.
      </p>
    </div>
  )
}
