"use client"

import { useRouter } from "next/navigation"
import { MailIcon } from "lucide-react"
import { useId, useMemo, useState, useTransition } from "react"
import { z } from "zod"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import type { Event } from "@/lib/adapters/types"

import { sendEventBlastAction } from "../api/actions"
import type { EventRegistration } from "../api/eventRegistrations"
import { BLAST_BODY_MAX, BLAST_SUBJECT_MAX, sendBlastSchema } from "../schemas/blastSchema"
import {
  BLAST_AUDIENCES,
  blastAudienceLabel,
  blastRecipients,
  blastRecipientsPhrase,
  isBlastAudience,
  type BlastAudience,
} from "../utils/blastAudience"
import { reviewQueueLabel } from "../utils/reviewQueue"
import { blastErrorMessage } from "./eventErrorMessages"

type FieldErrors = { subject?: string; body?: string }

function SendBlastForm({
  event,
  registrations,
  emailConfigured,
  onDone,
}: Omit<SendBlastButtonProps, "variant"> & { onDone: () => void }) {
  const router = useRouter()
  const id = useId()
  const queue = reviewQueueLabel(event)
  const [audience, setAudience] = useState<BlastAudience>("registered")
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [sending, startSending] = useTransition()

  const signUps = useMemo(
    () => registrations.map((r) => ({ status: r.status, attendance_status: r.attendance_status, email: r.volunteer?.user?.email })),
    [registrations]
  )
  const count = blastRecipients(audience, signUps).length
  const audienceItems = Object.fromEntries(BLAST_AUDIENCES.map((value) => [value, blastAudienceLabel(value, queue)]))

  function submit(formEvent: React.FormEvent) {
    formEvent.preventDefault()
    setError(null)
    const parsed = sendBlastSchema.safeParse({ subject, body, audience })
    if (!parsed.success) {
      const errors = z.flattenError(parsed.error).fieldErrors
      setFieldErrors({ subject: errors.subject?.[0], body: errors.body?.[0] })
      return
    }
    setFieldErrors({})

    startSending(async () => {
      const result = await sendEventBlastAction(event.id, parsed.data)
      if (!result.ok) {
        if (result.error.type === "validation") {
          const { subject: subjectError, body: bodyError } = result.error.fieldErrors
          setFieldErrors({ subject: subjectError?.[0], body: bodyError?.[0] })
        }
        setError(blastErrorMessage(result.error))
        return
      }
      const { deliveryStatus, recipients } = result.data
      const people = `${recipients} ${recipients === 1 ? "volunteer" : "volunteers"}`
      if (deliveryStatus === "sent") toast.success(`Blast sent to ${people}.`)
      else if (deliveryStatus === "not_configured") {
        toast.info("Saved, not emailed: email isn't set up", {
          description: `It's in the blast history. None of the ${people} received it.`,
        })
      } else {
        toast.error("Saved, but the email didn't go out", { description: "It's in the blast history marked Failed." })
      }
      onDone()
      router.refresh()
    })
  }

  return (
    <form noValidate onSubmit={submit} className="contents">
      <ModalBody className="flex flex-col gap-5">
        {/* Figma `1598:14212`: "To  5 registered volunteers". Announced as the audience changes. */}
        <p aria-live="polite" className="flex flex-wrap gap-x-3 rounded-sm bg-muted px-3 py-2.5 text-body-sm">
          <span className="font-medium">To</span>
          <span>{blastRecipientsPhrase(audience, count, queue)}</span>
        </p>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-audience`}>Audience</Label>
          <Select
            value={audience}
            items={audienceItems}
            disabled={sending}
            onValueChange={(value) => {
              if (isBlastAudience(value)) setAudience(value)
            }}
          >
            <SelectTrigger id={`${id}-audience`} size="lg" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BLAST_AUDIENCES.map((value) => (
                <SelectItem key={value} value={value}>
                  {audienceItems[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-subject`}>
            Subject
            <span aria-hidden className="text-danger">
              *
            </span>
          </Label>
          <Input
            id={`${id}-subject`}
            size="lg"
            required
            maxLength={BLAST_SUBJECT_MAX}
            placeholder="Enter a subject"
            value={subject}
            disabled={sending}
            aria-invalid={fieldErrors.subject ? true : undefined}
            aria-describedby={fieldErrors.subject ? `${id}-subject-error` : undefined}
            onChange={(e) => setSubject(e.target.value)}
          />
          {fieldErrors.subject && (
            <p id={`${id}-subject-error`} className="text-body-sm text-danger">
              {fieldErrors.subject}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-body`}>
            Message
            <span aria-hidden className="text-danger">
              *
            </span>
          </Label>
          <Textarea
            id={`${id}-body`}
            required
            maxLength={BLAST_BODY_MAX}
            placeholder="Write your message"
            rows={4}
            value={body}
            disabled={sending}
            aria-invalid={fieldErrors.body ? true : undefined}
            aria-describedby={[fieldErrors.body && `${id}-body-error`, `${id}-note`].filter(Boolean).join(" ")}
            onChange={(e) => setBody(e.target.value)}
          />
          {fieldErrors.body && (
            <p id={`${id}-body-error`} className="text-body-sm text-danger">
              {fieldErrors.body}
            </p>
          )}
          <p id={`${id}-note`} className="text-caption-sm text-muted-foreground">
            {emailConfigured
              ? "Each volunteer gets their own copy. It's kept in this event's blast history."
              : "Email isn't set up yet, so this is saved to the blast history but not emailed to anyone."}
          </p>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </ModalBody>
      <ModalFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={sending} />}>Cancel</DialogClose>
        <Button type="submit" disabled={sending || count === 0}>
          {sending ? "Sending…" : "Send Blast"}
        </Button>
      </ModalFooter>
    </form>
  )
}

export type SendBlastButtonProps = {
  event: Event
  /** The roster, to count who the blast goes to before it's sent. */
  registrations: EventRegistration[]
  /** False while no email provider is set up: the dialog says the blast is only saved. */
  emailConfigured: boolean
  /** Secondary beside Add Volunteer (Figma roster tabs); primary on the Blasts tab. */
  variant?: "default" | "outline"
}

/**
 * Figma "Send Blast" (button on every manage tab; dialog `1598:14212`): a
 * subject and a message to an audience of the event's roster, with how many
 * people that is shown before anything is sent.
 */
export function SendBlastButton({ variant = "outline", ...props }: SendBlastButtonProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button type="button" variant={variant} onClick={() => setOpen(true)}>
        <MailIcon aria-hidden data-icon="inline-start" />
        Send Blast
      </Button>
      {open && (
        <Dialog open onOpenChange={(next) => !next && setOpen(false)}>
          <ModalContent className="sm:max-w-139">
            <ModalHeader>
              <ModalTitle>Send Blast</ModalTitle>
            </ModalHeader>
            <SendBlastForm {...props} onDone={() => setOpen(false)} />
          </ModalContent>
        </Dialog>
      )}
    </>
  )
}
