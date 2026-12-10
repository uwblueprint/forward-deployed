import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { EventBlast } from "../api/eventBlasts"
import { BlastsTab } from "./BlastsTab"

function blast(id: string, overrides: Partial<EventBlast> = {}): EventBlast {
  return {
    id,
    subject: "Parking update",
    body: "Use the north lot.",
    audience: "registered",
    created_at: "2026-11-12T15:00:00.000Z",
    sent_at: null,
    recipient_count: 2,
    delivery_status: "not_configured",
    error: null,
    sender: { first_name: "Sam", last_name: "Lee" },
    ...overrides,
  } as EventBlast
}

const send = <button type="button">Send Blast</button>

describe("BlastsTab", () => {
  it("lists each blast with its audience, recipients, status in words, date and sender", () => {
    render(
      <BlastsTab
        event={{ requires_approval: true }}
        blasts={[
          blast("b1"),
          blast("b2", { subject: "Thanks", audience: "pending", delivery_status: "sent", recipient_count: 1, sent_at: "2026-11-13T15:00:00.000Z" }),
          blast("b3", { subject: "Oops", delivery_status: "failed", error: "The provider refused it.", sender: null }),
        ]}
        sendButton={send}
      />
    )
    const row = (subject: string) => screen.getByRole("button", { name: subject }).closest("tr")!
    expect(within(row("Parking update")).getByText("Not emailed")).toBeInTheDocument()
    expect(within(row("Parking update")).getByText("2 recipients")).toBeInTheDocument()
    expect(within(row("Parking update")).getByText("by Sam Lee")).toBeInTheDocument()
    expect(within(row("Thanks")).getByText("Volunteers pending review")).toBeInTheDocument()
    expect(within(row("Thanks")).getByText("Sent")).toBeInTheDocument()
    expect(within(row("Thanks")).getByText("1 recipient")).toBeInTheDocument()
    expect(within(row("Oops")).getByText("Failed")).toBeInTheDocument()
    expect(within(row("Oops")).getByText("by A removed account")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Send Blast" })).toBeInTheDocument()
  })

  it("opens a blast's details, saying it wasn't emailed", async () => {
    const user = userEvent.setup()
    render(<BlastsTab event={{ requires_approval: false }} blasts={[blast("b1")]} sendButton={send} />)
    await user.click(screen.getByRole("button", { name: "Parking update" }))
    const dialog = await screen.findByRole("dialog", { name: "Blast details" })
    expect(within(dialog).getByText("Use the north lot.")).toBeInTheDocument()
    expect(within(dialog).getByText("Registered volunteers")).toBeInTheDocument()
    expect(within(dialog).getByText("Sam Lee")).toBeInTheDocument()
    expect(within(dialog).getByText(/Saved, not emailed: email isn't set up/)).toBeInTheDocument()
  })

  it("shows an empty history with Send Blast", () => {
    render(<BlastsTab event={{ requires_approval: false }} blasts={[]} sendButton={send} />)
    expect(screen.getByRole("heading", { name: "Blast history" })).toBeInTheDocument()
    expect(screen.getByText("No blasts yet")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Send Blast" })).toBeInTheDocument()
  })

  it("says so when the history couldn't be loaded", () => {
    render(<BlastsTab event={{ requires_approval: false }} blasts={null} sendButton={send} />)
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load the blast history")
  })
})
