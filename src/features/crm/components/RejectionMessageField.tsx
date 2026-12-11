"use client"

import { useId } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export const MESSAGE_LIMIT = 2000
// Long text scrolls inside the box instead of pushing the buttons off screen.
export const TEXTAREA_CLASS = "max-h-40 overflow-y-auto wrap-anywhere"

export type RejectionMessageFieldProps = {
  /** Ticked: the reviewer writes the message. Unticked: the organization's default goes out. */
  custom: boolean
  onCustomChange: (custom: boolean) => void
  message: string
  onMessageChange: (message: string) => void
  /** The organization's default rejection message, if it has one. */
  defaultMessage: string | null
  disabled?: boolean
}

/** What to send for a rejection: the reviewer's own words, or undefined so the database fills in the default. */
export function rejectionMessage(custom: boolean, message: string): string | undefined {
  return (custom && message.trim()) || undefined
}

/**
 * Figma reject dialog: "Message to applicant (optional)" with a box that only
 * opens once ticked. Unticked, the box shows (greyed) the default message the
 * applicant will get instead; ticking starts the reviewer from that text.
 */
export function RejectionMessageField({
  custom,
  onCustomChange,
  message,
  onMessageChange,
  defaultMessage,
  disabled = false,
}: RejectionMessageFieldProps) {
  const hintId = useId()

  return (
    <div className="flex flex-col gap-3">
      <Label>
        <Checkbox
          checked={custom}
          disabled={disabled}
          onCheckedChange={(checked) => {
            onCustomChange(checked)
            if (checked && !message) onMessageChange(defaultMessage ?? "")
          }}
        />
        <span>
          Message to applicant <span className="text-caption-sm text-muted-foreground">(optional)</span>
        </span>
      </Label>
      <Textarea
        aria-label="Message to applicant"
        aria-describedby={hintId}
        disabled={!custom || disabled}
        value={custom ? message : (defaultMessage ?? "")}
        placeholder={custom ? "Write a message to the applicant" : "No message"}
        maxLength={MESSAGE_LIMIT}
        className={TEXTAREA_CLASS}
        onChange={(event) => onMessageChange(event.target.value)}
      />
      <p id={hintId} className="sr-only">
        {custom
          ? "Sent to the applicant with the rejection. Leave it blank to send your organization's default instead."
          : defaultMessage
            ? "Your organization's default message is sent. Tick the box to write your own."
            : "No message is sent. Tick the box to write one."}
      </p>
    </div>
  )
}
