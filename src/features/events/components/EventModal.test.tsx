import { Activity } from "react"
import { render, screen, waitFor } from "@testing-library/react"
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

  it("opens again when its route is shown again after being closed (Next keeps hidden routes' state)", async () => {
    const user = userEvent.setup()
    const modal = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <EventModal>
          <EventModalHeader title="Register for Event" />
          <ModalBody>Event body</ModalBody>
        </EventModal>
      </Activity>
    )
    const { rerender } = render(modal("visible"))

    await user.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    // Back to the list, then the same event opened from it again.
    rerender(modal("hidden"))
    rerender(modal("visible"))

    expect(await screen.findByRole("dialog", { name: "Register for Event" })).toBeInTheDocument()
  })

  it("opens again when the same event is clicked before the list is back", async () => {
    const user = userEvent.setup()
    const [same, other] = ["/events/event-1", "/events/event-2"]
    window.history.pushState({}, "", same)
    render(
      <>
        {/* Like Next's Link: it cancels the browser's navigation and navigates itself. */}
        <a href={same} onClick={(event) => event.preventDefault()}>
          Same event
        </a>
        <a href={other} onClick={(event) => event.preventDefault()}>
          Other event
        </a>
        <EventModal>
          <EventModalHeader title="Register for Event" />
          <ModalBody>Event body</ModalBody>
        </EventModal>
      </>
    )

    await user.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    // The route was never hidden (back still on its way): only the same event reopens it here.
    await user.click(screen.getByRole("link", { name: "Other event" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    await user.click(screen.getByRole("link", { name: "Same event" }))
    expect(await screen.findByRole("dialog", { name: "Register for Event" })).toBeInTheDocument()
    window.history.pushState({}, "", "/")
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
