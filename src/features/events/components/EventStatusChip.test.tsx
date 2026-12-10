import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EventStatusChip, eventChip } from "./EventStatusChip"
import { NOW, testEvent } from "./testEvent"

const open = { eligible: true }

describe("eventChip", () => {
  it.each([
    ["spots on a card", testEvent(), open, "33 spots"],
    ["one spot", testEvent({ capacity: 8 }), open, "1 spot"],
    ["no limit", testEvent({ capacity: null }), open, "Open"],
    ["full", testEvent({ capacity: 7 }), open, "Full"],
    ["closed", testEvent({ registration_deadline: "2026-11-01T00:00:00.000Z" }), open, "Registration closed"],
    ["unavailable", testEvent({ status: "draft" }), open, "Unavailable"],
    ["not eligible", testEvent(), { eligible: false }, "Not eligible"],
    ["registered", testEvent(), { eligible: true, registered: true }, "Registered"],
    ["completed", testEvent({ status: "completed" }), { eligible: true, registered: true }, "Completed"],
    ["attended", testEvent({ status: "completed" }), { eligible: true, registered: true, attended: true }, "Attended"],
    ["cancelled", testEvent({ status: "cancelled" }), { eligible: true, registered: true }, "Cancelled"],
    ["withdrawn", testEvent(), { eligible: true, withdrawn: true }, "Registration cancelled"],
    ["in review", testEvent({ requires_approval: true }), { eligible: true, pending: true }, "In review"],
    ["on the waitlist", testEvent({ capacity: 7, waitlist_enabled: true }), { eligible: true, pending: true }, "On waitlist"],
    ["not accepted", testEvent(), { eligible: true, rejected: true }, "Not accepted"],
  ])("labels %s", (_case, event, options, label) => {
    expect(eventChip(event, NOW, options).label).toBe(label)
  })

  it("puts the event's own state before the volunteer's", () => {
    // A full event the volunteer holds a spot at is "Registered", not "Full".
    expect(eventChip(testEvent({ capacity: 7 }), NOW, { eligible: true, registered: true }).kind).toBe("registered")
    // Attendance only counts once the event is over.
    expect(eventChip(testEvent(), NOW, { eligible: true, registered: true, attended: true }).kind).toBe("registered")
  })

  it("spells out spots and fullness in the event detail", () => {
    expect(eventChip(testEvent(), NOW, { ...open, context: "detail" }).label).toBe("33 spots available")
    expect(eventChip(testEvent({ capacity: 7 }), NOW, { ...open, context: "detail" }).label).toBe("Event is fully registered")
  })
})

describe("EventStatusChip", () => {
  it("shows the label in words beside its icon", () => {
    render(<EventStatusChip chip={{ kind: "full", label: "Full" }} />)

    expect(screen.getByText("Full")).toBeInTheDocument()
  })
})
