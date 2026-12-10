import { describe, expect, it } from "vitest"

import type { EventRegistration } from "../api/eventRegistrations"
import { registrationStatusLabel, rosterCsv, rosterFileName } from "./rosterCsv"

function registration(overrides: Partial<EventRegistration> = {}): EventRegistration {
  return {
    id: "r1",
    event_id: "e1",
    status: "registered",
    attendance_status: null,
    custom_responses: null,
    created_at: "2026-11-10T15:00:00.000Z",
    updated_at: "2026-11-10T15:00:00.000Z",
    volunteer: { id: "v1", user: { first_name: "Morgan", last_name: "Chen", email: "m@example.com" } },
    ...overrides,
  } as EventRegistration
}

describe("registrationStatusLabel", () => {
  it("names each state, with a cancelled sign-up winning over attendance", () => {
    expect(registrationStatusLabel(registration())).toBe("Registered")
    expect(registrationStatusLabel(registration({ attendance_status: "attended" }))).toBe("Attended")
    expect(registrationStatusLabel(registration({ attendance_status: "no_show" }))).toBe("No Show")
    expect(registrationStatusLabel(registration({ status: "cancelled", attendance_status: "attended" }))).toBe("Cancelled")
  })

  it("names sign-ups waiting for review and rejected ones", () => {
    expect(registrationStatusLabel(registration({ status: "pending" }))).toBe("Pending review")
    expect(registrationStatusLabel(registration({ status: "rejected" }))).toBe("Rejected")
  })

  it("calls a waiting sign-up Waitlist when the event doesn't require approval", () => {
    expect(registrationStatusLabel(registration({ status: "pending" }), { requiresApproval: false })).toBe("Waitlist")
    expect(registrationStatusLabel(registration({ status: "pending" }), { requiresApproval: true })).toBe("Pending review")
  })
})

// Two hours long.
const event = { starts_at: "2026-11-21T15:00:00Z", ends_at: "2026-11-21T17:00:00Z", requires_approval: false }

describe("rosterCsv", () => {
  it("writes one row per sign-up under a header", () => {
    const csv = rosterCsv([registration(), registration({ id: "r2", volunteer: null, status: "cancelled" })], { event })
    expect(csv).toBe(
      "\uFEFFName,Email,Signed up,Status,Role,Hours\r\nMorgan Chen,m@example.com,2026-11-10,Registered,,\r\n,,2026-11-10,Cancelled,,\r\n"
    )
  })

  it("names each sign-up's role and the hours credited to anyone who attended", () => {
    const csv = rosterCsv(
      [
        registration({ attendance_status: "attended", role_id: "role-1" }),
        registration({ id: "r2", attendance_status: "attended", hours: 1.25 }),
        registration({ id: "r3", attendance_status: "no_show", role_id: "gone" }),
        registration({ id: "r4", status: "pending" }),
      ],
      { event, roles: [{ id: "role-1", name: "Setup" }] }
    )
    expect(csv.split("\r\n").slice(1, 5)).toEqual([
      "Morgan Chen,m@example.com,2026-11-10,Attended,Setup,2",
      "Morgan Chen,m@example.com,2026-11-10,Attended,,1.25",
      "Morgan Chen,m@example.com,2026-11-10,No Show,,",
      "Morgan Chen,m@example.com,2026-11-10,Waitlist,,",
    ])
  })
})

describe("rosterFileName", () => {
  it("makes a file name from the title", () => {
    expect(rosterFileName("Community Food Pantry Sort!")).toBe("community-food-pantry-sort-roster.csv")
    expect(rosterFileName("???")).toBe("event-roster.csv")
  })
})
