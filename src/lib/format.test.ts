import { describe, expect, it } from "vitest"

import { capitalize, emergencyContactLine, formatCalendarDate, formatDate, formatFileSize, formatTableDate, fullName } from "./format"

describe("formatDate", () => {
  it("formats in the organization's time zone, not UTC", () => {
    // 03:30 UTC on the 10th is still the 9th in Toronto.
    expect(formatDate("2026-10-10T03:30:00Z")).toBe("Oct 9, 2026")
    expect(formatDate("2026-10-09T12:00:00Z")).toBe("Oct 9, 2026")
  })

  it("shows a dash for a missing date", () => {
    expect(formatDate(null)).toBe("—")
    expect(formatDate(undefined)).toBe("—")
  })
})

describe("fullName", () => {
  it("joins whichever names exist", () => {
    expect(fullName({ first_name: "Zara", last_name: "Ali" })).toBe("Zara Ali")
    expect(fullName({ first_name: "Zara", last_name: null })).toBe("Zara")
    expect(fullName({ first_name: null, last_name: "Ali" })).toBe("Ali")
    expect(fullName({ first_name: null, last_name: null })).toBe("")
    expect(fullName(null)).toBe("")
  })
})

describe("capitalize", () => {
  it("upper-cases the first letter only", () => {
    expect(capitalize("monday")).toBe("Monday")
    expect(capitalize("")).toBe("")
  })
})

describe("formatTableDate", () => {
  it("writes a table date the way Figma does, in the organization's zone", () => {
    expect(formatTableDate("2026-12-04T15:00:00Z")).toBe("Dec 04, 2026")
    expect(formatTableDate("2026-10-10T03:30:00Z")).toBe("Oct 09, 2026")
  })
})

describe("formatCalendarDate", () => {
  it("shows a date column as written, never shifted by a time zone", () => {
    expect(formatCalendarDate("1990-02-02")).toBe("Feb 2, 1990")
    expect(formatCalendarDate("1990-12-31")).toBe("Dec 31, 1990")
  })

  it("shows a dash for nothing, or for something that isn't a date", () => {
    expect(formatCalendarDate(null)).toBe("—")
    expect(formatCalendarDate("02/02/1990")).toBe("—")
  })
})

describe("formatFileSize", () => {
  it("shows megabytes to one decimal, and small files in KB", () => {
    expect(formatFileSize(2.4 * 1024 * 1024)).toBe("2.4 MB")
    expect(formatFileSize(40 * 1024)).toBe("40 KB")
    expect(formatFileSize(10)).toBe("1 KB")
  })

  it("keeps the decimal on a whole number of megabytes", () => {
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB")
  })
})

describe("emergencyContactLine", () => {
  const contact = {
    emergency_contact_name: "Jamie Lee",
    emergency_contact_relationship: "Sibling",
    emergency_contact_phone: "555-987-6543",
  }

  it("reads name (relationship) · phone", () => {
    expect(emergencyContactLine(contact)).toBe("Jamie Lee (Sibling) · 555-987-6543")
  })

  it("leaves out what isn't set", () => {
    expect(emergencyContactLine({ ...contact, emergency_contact_relationship: null })).toBe("Jamie Lee · 555-987-6543")
    expect(emergencyContactLine({ ...contact, emergency_contact_phone: null })).toBe("Jamie Lee (Sibling)")
    expect(emergencyContactLine({ ...contact, emergency_contact_name: null, emergency_contact_relationship: null })).toBe(
      "555-987-6543"
    )
  })
})
