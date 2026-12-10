"use client"

import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

import { fromZonedInput } from "../utils/formatEvent"
import { DateTimeFields } from "./DateTimeFields"

type DialogProps<T> = {
  /** The form's current value; the dialog edits a copy until Save changes. */
  value: T
  onSave: (value: T) => void
  onClose: () => void
}

/** Whole numbers only: Number("1.5") and Number("1e3") would both pass a looser check. */
export function capacityError(text: string): string | null {
  return /^\d+$/.test(text.trim()) && Number(text) >= 1 ? null : "Enter a whole number of at least 1"
}

/**
 * Figma "Event Capacity" (`1284:71865`): "Limit Event Capacity" turns the
 * number on; off means anyone can sign up. "Over Capacity Waitlist" is left
 * out until staff can review the people waiting.
 */
export function EventCapacityDialog({ value, onSave, onClose }: DialogProps<string>) {
  const id = useId()
  const [limited, setLimited] = useState(value !== "")
  const [capacity, setCapacity] = useState(value)
  const [error, setError] = useState<string | null>(null)

  function save() {
    if (!limited) return onSave("")
    const problem = capacityError(capacity)
    if (problem) return setError(problem)
    onSave(capacity.trim())
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ModalContent className="sm:max-w-139">
        <ModalHeader>
          <ModalTitle>Event Capacity</ModalTitle>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <Label className="justify-between font-medium">
            Limit Event Capacity
            <Switch
              checked={limited}
              onCheckedChange={(checked) => {
                setLimited(checked)
                setError(null)
              }}
            />
          </Label>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor={`${id}-capacity`} className="font-medium">
                Event Capacity
              </Label>
              <Input
                id={`${id}-capacity`}
                inputMode="numeric"
                className="w-28"
                value={capacity}
                disabled={!limited}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-capacity-error` : undefined}
                onChange={(event) => {
                  setCapacity(event.target.value)
                  setError(null)
                }}
              />
            </div>
            {error && (
              <p id={`${id}-capacity-error`} className="text-right text-body-sm text-danger">
                {error}
              </p>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Discard Changes</DialogClose>
          <Button type="button" onClick={save}>
            Save changes
          </Button>
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}

/** Why a registration end can't be saved, or null. Blank is fine: sign-ups then close at the start. */
export function registrationEndError(value: string, startsAt: string): string | null {
  if (value === "") return null
  const deadline = fromZonedInput(value)
  if (!deadline) return "Enter both a date and a time, or leave both blank"
  const start = fromZonedInput(startsAt)
  if (start && Date.parse(deadline) > Date.parse(start)) return "Registration can't close after the event starts"
  return null
}

/**
 * Figma "Registration" (`1284:72069`). The designers moved Registration End
 * here from the main form ("put in registration"). Per-event questions need
 * schema the database doesn't have yet; the organization's own questions are
 * asked of every sign-up, so the dialog says where they live instead.
 */
export function EventRegistrationDialog({
  value,
  startsAt,
  onSave,
  onClose,
}: DialogProps<string> & { /** The form's start, so the end can't be set after it. */ startsAt: string }) {
  const [deadline, setDeadline] = useState(value)
  const [error, setError] = useState<string | null>(null)

  function save() {
    const problem = registrationEndError(deadline, startsAt)
    if (problem) return setError(problem)
    onSave(deadline)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ModalContent className="sm:max-w-139">
        <ModalHeader>
          <ModalTitle>Registration</ModalTitle>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <p className="text-caption-sm text-muted-foreground">
            Name and email are collected automatically. Volunteers also answer your organization&apos;s sign-up
            questions, which an admin sets in Settings.
          </p>
          <DateTimeFields
            id="event-registration_deadline"
            legend="Registration End"
            name="Registration end"
            value={deadline}
            hint="Leave blank to close sign-ups when the event starts. All times are Eastern Time."
            error={error ?? undefined}
            onChange={(next) => {
              setDeadline(next)
              setError(null)
            }}
          />
        </ModalBody>
        <ModalFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" onClick={save}>
            Save changes
          </Button>
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}
