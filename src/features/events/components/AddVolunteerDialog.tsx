"use client"

import { Combobox } from "@base-ui/react/combobox"
import { useRouter } from "next/navigation"
import { CheckIcon, ChevronDownIcon, PlusIcon } from "lucide-react"
import { useEffect, useId, useState, useTransition } from "react"

import { CustomFieldQuestions, toCustomFieldAnswers, type QuestionValues } from "@/components/common/custom-fields"
import { LoadingState } from "@/components/common/states"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import { inputVariants } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toast"
import { validateCustomFieldAnswers } from "@/lib/customFieldAnswers"
import { cn } from "@/lib/utils"

import { addVolunteerToEventAction, getVolunteersToAddAction } from "../api/actions"
import type { AddVolunteerOptions, VolunteerOption } from "../api/staffRegistrations"
import { addVolunteerErrorMessage } from "./eventErrorMessages"

/** Case-insensitive match on the name or the email. */
export function matchesVolunteer(volunteer: VolunteerOption, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return volunteer.name.toLowerCase().includes(needle) || (volunteer.email?.toLowerCase().includes(needle) ?? false)
}

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; options: AddVolunteerOptions }

function AddVolunteerForm({ eventId, eventTitle, onDone }: { eventId: string; eventTitle: string; onDone: () => void }) {
  const router = useRouter()
  const inputId = useId()
  const [load, setLoad] = useState<Load>({ state: "loading" })
  const [selected, setSelected] = useState<VolunteerOption | null>(null)
  const [values, setValues] = useState<QuestionValues>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()

  useEffect(() => {
    let current = true
    getVolunteersToAddAction(eventId)
      .then((result) => {
        if (!current) return
        setLoad(result.ok ? { state: "ready", options: result.data } : { state: "error", message: addVolunteerErrorMessage(result.error) })
      })
      .catch(() => current && setLoad({ state: "error", message: "Couldn't load volunteers. Close this and try again." }))
    return () => {
      current = false
    }
  }, [eventId])

  const questions = load.state === "ready" ? load.options.questions : []

  function submit() {
    setError(null)
    if (!selected) {
      setError("Choose a volunteer to add.")
      return
    }
    const answers = toCustomFieldAnswers(questions, values)
    const checked = validateCustomFieldAnswers(questions, answers)
    if (!checked.ok) {
      setFieldErrors(checked.fieldErrors)
      setError("Check the highlighted answers.")
      return
    }
    setFieldErrors({})

    startSaving(async () => {
      const result = await addVolunteerToEventAction(eventId, selected.id, answers)
      if (!result.ok) {
        if (result.error.type === "validation") {
          // "answers" is the database's own check; its message isn't for people.
          const { answers: databaseCheck, ...perQuestion } = result.error.fieldErrors
          setFieldErrors(perQuestion)
          setError(
            databaseCheck && Object.keys(perQuestion).length === 0
              ? "The sign-up questions changed. Close this and try again."
              : "Check the highlighted answers."
          )
          return
        }
        setError(addVolunteerErrorMessage(result.error))
        if (result.error.type === "already-registered" || result.error.type === "full") router.refresh()
        return
      }
      toast.success(`${selected.name} is signed up for ${eventTitle}.`)
      onDone()
      router.refresh()
    })
  }

  if (load.state === "loading") {
    return (
      <ModalBody>
        <LoadingState label="Loading volunteers" />
      </ModalBody>
    )
  }
  if (load.state === "error") {
    return (
      <>
        <ModalBody>
          <Alert variant="destructive">
            <AlertDescription>{load.message}</AlertDescription>
          </Alert>
        </ModalBody>
        <ModalFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Close</DialogClose>
        </ModalFooter>
      </>
    )
  }

  const { volunteers } = load.options

  return (
    <>
      <ModalBody className="flex flex-col gap-5">
        {volunteers.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">
            Every approved volunteer is already signed up for this event.
          </p>
        ) : (
          <Combobox.Root
            items={volunteers}
            value={selected}
            onValueChange={(value: VolunteerOption | null) => {
              setSelected(value)
              setError(null)
            }}
            itemToStringLabel={(volunteer: VolunteerOption) => volunteer.name}
            isItemEqualToValue={(item: VolunteerOption, value: VolunteerOption) => item.id === value.id}
            filter={matchesVolunteer}
            limit={50}
            disabled={saving}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={inputId}>Volunteer</Label>
              <Combobox.InputGroup className="relative">
                <Combobox.Input
                  id={inputId}
                  placeholder="Search by name or email"
                  aria-invalid={error && !selected ? true : undefined}
                  className={cn(inputVariants({ size: "lg" }), "pr-10")}
                />
                <Combobox.Trigger
                  aria-label="Show volunteers"
                  className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <ChevronDownIcon aria-hidden className="size-4" />
                </Combobox.Trigger>
              </Combobox.InputGroup>
              <p className="text-caption-sm text-muted-foreground">Approved volunteers who aren&apos;t signed up yet.</p>
            </div>
            <Combobox.Portal>
              <Combobox.Positioner sideOffset={6} className="isolate z-50">
                <Combobox.Popup className="max-h-(--available-height) w-(--anchor-width) overflow-y-auto rounded-sm border border-border bg-popover p-[5px] text-popover-foreground shadow-elevated outline-none">
                  <Combobox.Empty className="px-2 py-1.5 text-body-sm text-muted-foreground empty:hidden">
                    No approved volunteers match.
                  </Combobox.Empty>
                  <Combobox.List className="max-h-72 outline-none">
                    {(volunteer: VolunteerOption) => (
                      <Combobox.Item
                        key={volunteer.id}
                        value={volunteer}
                        className="relative flex cursor-default items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 outline-none select-none data-highlighted:bg-accent data-selected:text-info"
                      >
                        <Combobox.ItemIndicator className="absolute left-2 flex size-4 items-center justify-center">
                          <CheckIcon aria-hidden className="size-4" />
                        </Combobox.ItemIndicator>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-body-md">{volunteer.name}</span>
                          {volunteer.email && (
                            <span className="truncate text-caption-sm text-muted-foreground">{volunteer.email}</span>
                          )}
                        </span>
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        )}

        {volunteers.length > 0 && questions.length > 0 && (
          <section aria-labelledby={`${inputId}-questions`} className="flex flex-col gap-3">
            <div className="flex flex-col gap-0.5">
              <h3 id={`${inputId}-questions`} className="text-header-sm">
                Sign-up questions
              </h3>
              <p className="text-caption-sm text-muted-foreground">Ask the volunteer, as they would answer when signing up.</p>
            </div>
            <CustomFieldQuestions
              questions={questions}
              values={values}
              errors={fieldErrors}
              disabled={saving}
              onChange={(id, value) => setValues((current) => ({ ...current, [id]: value }))}
            />
          </section>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </ModalBody>
      <ModalFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={saving} />}>Cancel</DialogClose>
        {volunteers.length > 0 && (
          <Button type="button" disabled={saving} onClick={submit}>
            {saving ? "Adding…" : "Add Volunteer"}
          </Button>
        )}
      </ModalFooter>
    </>
  )
}

export type AddVolunteerButtonProps = {
  eventId: string
  eventTitle: string
}

/**
 * Figma "Add Volunteer" (button on every manage tab; dialog `1283:70410`, with
 * the type-to-search the designers asked for). Staff sign an approved
 * volunteer up, answering the organization's sign-up questions for them.
 */
export function AddVolunteerButton({ eventId, eventTitle }: AddVolunteerButtonProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden data-icon="inline-start" />
        Add Volunteer
      </Button>
      {open && (
        <Dialog open onOpenChange={(next) => !next && setOpen(false)}>
          <ModalContent className="sm:max-w-139">
            <ModalHeader>
              <ModalTitle>Add Volunteer</ModalTitle>
            </ModalHeader>
            <AddVolunteerForm eventId={eventId} eventTitle={eventTitle} onDone={() => setOpen(false)} />
          </ModalContent>
        </Dialog>
      )}
    </>
  )
}
