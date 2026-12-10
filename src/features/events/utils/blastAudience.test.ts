import { describe, expect, it } from "vitest"

import { blastAudienceLabel, blastRecipients, blastRecipientsPhrase, isBlastAudience } from "./blastAudience"

const roster = [
  { status: "registered" as const, attendance_status: null, email: "ann@example.com" },
  { status: "registered" as const, attendance_status: "attended", email: "Bo@Example.com" },
  { status: "pending" as const, attendance_status: null, email: "cy@example.com" },
  { status: "cancelled" as const, attendance_status: null, email: "dee@example.com" },
  { status: "rejected" as const, attendance_status: null, email: "eve@example.com" },
  // The same person can't be emailed twice, and someone with no address isn't counted.
  { status: "registered" as const, attendance_status: null, email: "ann@example.com" },
  { status: "registered" as const, attendance_status: null, email: null },
]

describe("blastRecipients", () => {
  it("picks each audience's distinct addresses, never cancelled or rejected sign-ups", () => {
    expect(blastRecipients("registered", roster)).toEqual(["ann@example.com", "bo@example.com"])
    expect(blastRecipients("pending", roster)).toEqual(["cy@example.com"])
    expect(blastRecipients("attended", roster)).toEqual(["bo@example.com"])
    expect(blastRecipients("everyone", roster)).toEqual(["ann@example.com", "bo@example.com", "cy@example.com"])
  })
})

describe("blast labels", () => {
  it("names the waiting audience after the event's queue", () => {
    expect(blastAudienceLabel("pending", "Waitlist")).toBe("Waitlisted volunteers")
    expect(blastAudienceLabel("pending", "Pending review")).toBe("Volunteers pending review")
    expect(blastAudienceLabel("registered", "Waitlist")).toBe("Registered volunteers")
  })

  it("says how many people a blast goes to", () => {
    expect(blastRecipientsPhrase("registered", 5, "Waitlist")).toBe("5 registered volunteers")
    expect(blastRecipientsPhrase("attended", 1, "Waitlist")).toBe("1 volunteer who attended")
  })

  it("recognises the audiences the database accepts", () => {
    expect(isBlastAudience("everyone")).toBe(true)
    expect(isBlastAudience("cancelled")).toBe(false)
  })
})
