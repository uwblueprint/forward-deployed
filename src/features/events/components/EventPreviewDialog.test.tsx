import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { EventPreviewButton } from "./EventPreviewDialog"
import { NOW, testEvent } from "./testEvent"

describe("EventPreviewButton", () => {
  it("shows staff what volunteers see about the event", async () => {
    const user = userEvent.setup()
    render(
      <EventPreviewButton
        event={testEvent({
          starts_at: "2026-11-21T23:00:00.000Z",
          ends_at: "2026-11-22T01:00:00.000Z",
          registration_deadline: "2026-11-20T23:00:00.000Z",
        })}
        now={NOW}
      />
    )
    await user.click(screen.getByRole("button", { name: "View Event" }))
    const dialog = await screen.findByRole("dialog", { name: "View Event" })

    expect(within(dialog).getByRole("heading", { name: "Community Food Pantry Sort" })).toBeInTheDocument()
    expect(within(dialog).getByText("Food security")).toBeInTheDocument()
    expect(within(dialog).getByText("7 / 40 registered")).toBeInTheDocument()
    expect(within(dialog).getByText("Saturday, Nov 21, 2026, 6:00–8:00 PM EST")).toBeInTheDocument()
    expect(within(dialog).getByText("Nov 20, 2026, 6:00 PM")).toBeInTheDocument()
    expect(within(dialog).getByText("Sort and pack donated groceries.")).toBeInTheDocument()
    expect(within(dialog).getByRole("heading", { name: "Requirements" })).toBeInTheDocument()
  })

  it("says sign-ups close at the start when there is no registration end", async () => {
    const user = userEvent.setup()
    render(<EventPreviewButton event={testEvent({ requirements: null })} now={NOW} />)
    await user.click(screen.getByRole("button", { name: "View Event" }))
    const dialog = await screen.findByRole("dialog", { name: "View Event" })
    expect(within(dialog).getByText("When the event starts")).toBeInTheDocument()
    expect(within(dialog).queryByRole("heading", { name: "Requirements" })).not.toBeInTheDocument()
  })
})
