import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { capacityError, EventCapacityDialog, EventRegistrationDialog, registrationEndError } from "./EventSettingsDialogs"

describe("capacityError and registrationEndError", () => {
  it("takes whole numbers of at least 1", () => {
    expect(capacityError("12")).toBeNull()
    expect(capacityError("0")).toBe("Enter a whole number of at least 1")
    expect(capacityError("1e3")).not.toBeNull()
  })

  it("allows a blank end, or one no later than the start", () => {
    expect(registrationEndError("", "2099-10-31T18:00")).toBeNull()
    expect(registrationEndError("2099-10-31T18:00", "2099-10-31T18:00")).toBeNull()
    expect(registrationEndError("2099-10-31T18:01", "2099-10-31T18:00")).toBe(
      "Registration can't close after the event starts"
    )
    expect(registrationEndError("2099-10-31", "2099-10-31T18:00")).toBe(
      "Enter both a date and a time, or leave both blank"
    )
  })
})

describe("EventCapacityDialog", () => {
  it("turns the waitlist on with a limit", async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    render(<EventCapacityDialog value={{ capacity: "20", waitlist: false }} onSave={onSave} onClose={vi.fn()} />)
    const dialog = await screen.findByRole("dialog", { name: "Event Capacity" })

    const waitlist = within(dialog).getByRole("switch", { name: "Over Capacity Waitlist" })
    expect(waitlist).toHaveAccessibleDescription(
      "Waitlist opens when the capacity is reached. Only approved volunteers count towards it."
    )
    await user.click(waitlist)
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(onSave).toHaveBeenCalledWith({ capacity: "20", waitlist: true })
  })

  it("refuses a new limit below the volunteers already registered", async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    render(
      <EventCapacityDialog value={{ capacity: "20", waitlist: false }} registered={12} onSave={onSave} onClose={vi.fn()} />
    )
    const dialog = await screen.findByRole("dialog", { name: "Event Capacity" })
    const input = within(dialog).getByRole("textbox", { name: "Event Capacity" })

    await user.clear(input)
    await user.type(input, "11")
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(within(dialog).getByText(
      "12 volunteers are already registered. Choose 12 or more, or cancel sign-ups first."
    )).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()

    // Lifting the limit is always fine.
    await user.click(within(dialog).getByRole("switch", { name: "Limit Event Capacity" }))
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(onSave).toHaveBeenCalledWith({ capacity: "", waitlist: false })
  })

  it("keeps a limit that was already under the count when it isn't changed", async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    render(<EventCapacityDialog value={{ capacity: "1", waitlist: false }} registered={2} onSave={onSave} onClose={vi.fn()} />)
    const dialog = await screen.findByRole("dialog", { name: "Event Capacity" })
    await user.click(within(dialog).getByRole("switch", { name: "Over Capacity Waitlist" }))
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(onSave).toHaveBeenCalledWith({ capacity: "1", waitlist: true })
  })

  it("turns the waitlist off with the limit", async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    render(<EventCapacityDialog value={{ capacity: "20", waitlist: true }} onSave={onSave} onClose={vi.fn()} />)
    const dialog = await screen.findByRole("dialog", { name: "Event Capacity" })

    await user.click(within(dialog).getByRole("switch", { name: "Limit Event Capacity" }))
    const waitlist = within(dialog).getByRole("switch", { name: "Over Capacity Waitlist" })
    expect(waitlist).toHaveAttribute("aria-checked", "false")
    expect(waitlist).toHaveAttribute("aria-disabled", "true")
    expect(waitlist).toHaveAccessibleDescription(/Limit the capacity to use it\.$/)
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(onSave).toHaveBeenCalledWith({ capacity: "", waitlist: false })
  })
})

describe("EventRegistrationDialog", () => {
  it("offers end days up to the start only, and clears the end with one button", async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    render(
      <EventRegistrationDialog
        value={{ deadline: "2099-10-30T09:00", questions: [] }}
        startsAt="2099-10-31T18:00"
        onSave={onSave}
        onClose={vi.fn()}
      />
    )
    const dialog = await screen.findByRole("dialog", { name: "Registration" })

    await user.click(within(dialog).getByRole("button", { name: "Registration end date, Oct 30, 2099" }))
    expect(await screen.findByRole("button", { name: "Next month" })).toBeDisabled()
    await user.click(screen.getByRole("button", { name: "Thursday, October 29, 2099" }))
    // Picking a day closes the calendar, not the dialog.
    expect(within(dialog).getByRole("button", { name: "Registration end date, Oct 29, 2099" })).toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "Clear registration end" }))
    expect(within(dialog).getByRole("button", { name: "Registration end date" })).toHaveTextContent("Select date")
    expect(within(dialog).getByLabelText("Registration end time")).toHaveValue("")
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(onSave).toHaveBeenCalledWith({ deadline: "", questions: [] })
  })

  it("lists the organization's questions read-only and checks the event's before saving", async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    render(
      <EventRegistrationDialog
        value={{ deadline: "", questions: [] }}
        startsAt="2099-10-31T18:00"
        organizationQuestions={[
          {
            id: "q-org",
            eventId: null,
            fieldName: "Emergency contact",
            fieldType: "text",
            required: true,
            options: [],
            description: null,
            position: 0,
          },
        ]}
        onSave={onSave}
        onClose={vi.fn()}
      />
    )
    const dialog = await screen.findByRole("dialog", { name: "Registration" })

    expect(within(dialog).getByText("Name and email are collected automatically and cannot be removed.")).toBeVisible()
    const organization = within(dialog).getByRole("region", { name: "Asked at every event" })
    expect(within(organization).getByText("Emergency contact")).toBeInTheDocument()
    expect(within(organization).getByText("Short Answer · Required")).toBeInTheDocument()
    expect(within(organization).queryByRole("textbox")).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "Add question" }))
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(within(dialog).getByRole("textbox", { name: "Question 1" })).toHaveAccessibleDescription("Enter the question")
    expect(onSave).not.toHaveBeenCalled()

    await user.type(within(dialog).getByRole("textbox", { name: "Question 1" }), "Any allergies?")
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(onSave).toHaveBeenCalledWith({
      deadline: "",
      questions: [expect.objectContaining({ fieldName: "Any allergies?", fieldType: "text" })],
    })
  })
})
