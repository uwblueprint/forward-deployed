import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { ModalBody } from "@/components/ui/dialog"

import { EventDetail } from "./EventDetail"
import { EventModal, EventModalHeader } from "./EventModal"
import { NOW, testEvent } from "./testEvent"

const mockBack = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: mockBack, refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }),
}))
vi.mock("../api/actions", () => ({ registerForEventAction: vi.fn(), cancelRegistrationAction: vi.fn() }))

describe("EventModal", () => {
  it("opens over the list and goes back to it when closed", async () => {
    const user = userEvent.setup()
    render(
      <EventModal>
        <EventModalHeader title="Register for Event" />
        <ModalBody>Event body</ModalBody>
      </EventModal>
    )

    expect(screen.getByRole("dialog", { name: "Register for Event" })).toBeInTheDocument()
    expect(screen.getByText("Event body")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Close" }))

    expect(mockBack).toHaveBeenCalled()
  })

  it.each([
    ["an open", testEvent(), "Register for Event"],
    ["a completed", testEvent({ status: "completed" }), "View completed event"],
  ])("names the dialog for %s event, with the event title as its heading", (_kind, event, name) => {
    render(
      <EventModal>
        <EventDetail event={event} questions={[]} registration={null} volunteerStatus="approved" now={NOW} variant="modal" />
      </EventModal>
    )

    expect(screen.getByRole("dialog", { name })).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 2, name: "Community Food Pantry Sort" })).toBeInTheDocument()
  })
})
