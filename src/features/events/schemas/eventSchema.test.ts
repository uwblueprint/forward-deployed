import { describe, expect, it } from "vitest"
import { z } from "zod"

import { eventFileProblem } from "./eventFiles"
import {
  eventCreateExtrasSchema,
  eventDocumentSchema,
  eventQuestionListSchema,
  eventQuestionSchema,
  eventRepeatSchema,
  eventRoleListSchema,
  eventRoleSchema,
  eventSchema,
  eventUpdateExtrasSchema,
  eventUpdateSchema,
} from "./eventSchema"

const valid = {
  title: "Saturday sorting shift",
  location: "Eastside Community Hub",
  starts_at: "2026-12-05T14:00:00.000Z",
  ends_at: "2026-12-05T17:00:00.000Z",
}

function fieldErrors(input: unknown) {
  const result = eventSchema.safeParse(input)
  return result.success ? {} : z.flattenError(result.error).fieldErrors
}

describe("eventSchema", () => {
  it("accepts the required fields and nulls the optional ones", () => {
    expect(eventSchema.parse(valid)).toEqual({
      ...valid,
      description: null,
      category: null,
      requirements: null,
      capacity: null,
      registration_deadline: null,
      host_name: null,
      additional_directions: null,
      cover_image_path: null,
      waiver_path: null,
    })
  })

  it("takes the host, directions, approval, waitlist and file paths", () => {
    const parsed = eventSchema.parse({
      ...valid,
      host_name: "  City of Mississauga ",
      additional_directions: "Use the side door",
      requires_approval: true,
      waitlist_enabled: true,
      cover_image_path: "org/cover.png",
      waiver_path: "",
    })
    expect(parsed).toMatchObject({
      host_name: "City of Mississauga",
      additional_directions: "Use the side door",
      requires_approval: true,
      waitlist_enabled: true,
      cover_image_path: "org/cover.png",
      waiver_path: null,
    })
    expect(fieldErrors({ ...valid, host_name: "x".repeat(201) })).toHaveProperty("host_name")
    expect(fieldErrors({ ...valid, additional_directions: "x".repeat(2001) })).toHaveProperty("additional_directions")
  })

  it("trims text and stores blank optional text as null", () => {
    const parsed = eventSchema.parse({ ...valid, title: "  Cleanup  ", description: "   " })
    expect(parsed.title).toBe("Cleanup")
    expect(parsed.description).toBeNull()
  })

  it("requires a title", () => {
    expect(fieldErrors({ ...valid, title: "   " })).toHaveProperty("title")
  })

  it("requires a location", () => {
    expect(fieldErrors({ ...valid, location: "   " })).toEqual({ location: ["Enter a location"] })
    expect(fieldErrors({ ...valid, location: undefined })).toHaveProperty("location")
  })

  it("requires the end to be after the start", () => {
    expect(fieldErrors({ ...valid, ends_at: valid.starts_at })).toEqual({ ends_at: ["End must be after the start"] })
    expect(fieldErrors({ ...valid, ends_at: "2026-12-05T13:00:00.000Z" })).toHaveProperty("ends_at")
  })

  it("compares instants, not strings, across offsets", () => {
    // 09:00-05:00 is 14:00Z, so this ends one minute after it starts.
    expect(fieldErrors({ ...valid, starts_at: "2026-12-05T09:00:00-05:00", ends_at: "2026-12-05T14:01:00Z" })).toEqual({})
  })

  it("requires a positive whole-number capacity when given", () => {
    expect(fieldErrors({ ...valid, capacity: 0 })).toHaveProperty("capacity")
    expect(fieldErrors({ ...valid, capacity: -3 })).toHaveProperty("capacity")
    expect(fieldErrors({ ...valid, capacity: 2.5 })).toHaveProperty("capacity")
    expect(fieldErrors({ ...valid, capacity: 1 })).toEqual({})
    expect(fieldErrors({ ...valid, capacity: null })).toEqual({})
  })

  it("allows a deadline up to the start, not after it", () => {
    expect(fieldErrors({ ...valid, registration_deadline: valid.starts_at })).toEqual({})
    expect(fieldErrors({ ...valid, registration_deadline: "2026-12-05T14:00:01.000Z" })).toEqual({
      registration_deadline: ["Registration deadline can't be after the start"],
    })
  })

  it("rejects timestamps without a timezone", () => {
    expect(fieldErrors({ ...valid, starts_at: "2026-12-05T14:00:00" })).toHaveProperty("starts_at")
  })

  it("does not accept a status", () => {
    expect(eventSchema.parse({ ...valid, status: "published" })).not.toHaveProperty("status")
  })
})

describe("eventUpdateSchema", () => {
  it("leaves omitted fields undefined and keeps explicit nulls", () => {
    expect(eventUpdateSchema.parse({ capacity: null })).toEqual({ capacity: null })
    expect(eventUpdateSchema.parse({})).toEqual({})
  })

  it("still validates the fields it is given", () => {
    expect(eventUpdateSchema.safeParse({ title: "" }).success).toBe(false)
    expect(eventUpdateSchema.safeParse({ capacity: 0 }).success).toBe(false)
  })
})

const QUESTION_ID = "11111111-1111-4111-8111-111111111111"

describe("eventQuestionSchema", () => {
  it("trims the question and helper text and nulls blank helper text", () => {
    expect(
      eventQuestionSchema.parse({ fieldName: "  Shirt size? ", fieldType: "text", required: true, description: "  " })
    ).toEqual({ fieldName: "Shirt size?", fieldType: "text", required: true, description: null, options: [] })
  })

  it("needs options for select questions and drops them for other types", () => {
    expect(eventQuestionSchema.safeParse({ fieldName: "Size", fieldType: "select", required: false }).success).toBe(false)
    expect(
      eventQuestionSchema.parse({ fieldName: "Size", fieldType: "text", required: false, options: ["S", "M"] }).options
    ).toEqual([])
    expect(
      eventQuestionSchema.safeParse({ fieldName: "Size", fieldType: "multiselect", required: false, options: ["S", "s"] })
        .success
    ).toBe(false)
  })

  it("accepts file questions and a saved question's id", () => {
    expect(
      eventQuestionSchema.parse({ id: QUESTION_ID, fieldName: "Upload your ID", fieldType: "file", required: true })
    ).toMatchObject({ id: QUESTION_ID, fieldType: "file" })
    expect(eventQuestionSchema.safeParse({ fieldName: "x", fieldType: "radio", required: true }).success).toBe(false)
  })

  it("keeps a list to 50 questions", () => {
    const question = { fieldName: "Q", fieldType: "text", required: false }
    expect(eventQuestionListSchema.safeParse(Array(50).fill(question)).success).toBe(true)
    expect(eventQuestionListSchema.safeParse(Array(51).fill(question)).success).toBe(false)
  })
})

describe("eventRoleSchema", () => {
  it("takes a name and optional whole-number spots", () => {
    expect(eventRoleSchema.parse({ name: " Driver " })).toEqual({ name: "Driver", spots: null })
    expect(eventRoleSchema.parse({ name: "Driver", spots: 3 })).toEqual({ name: "Driver", spots: 3 })
    expect(eventRoleSchema.safeParse({ name: "Driver", spots: 0 }).success).toBe(false)
    expect(eventRoleSchema.safeParse({ name: "Driver", spots: 1.5 }).success).toBe(false)
    expect(eventRoleSchema.safeParse({ name: "  " }).success).toBe(false)
  })

  it("refuses the same role twice, whatever the case", () => {
    expect(eventRoleListSchema.safeParse([{ name: "Driver" }, { name: "driver" }]).success).toBe(false)
    expect(eventRoleListSchema.safeParse([{ name: "Driver" }, { name: "Greeter" }]).success).toBe(true)
  })
})

describe("eventDocumentSchema", () => {
  it("needs a title and either a saved id or a new upload's path", () => {
    expect(eventDocumentSchema.safeParse({ title: "Map", path: "org/map.pdf" }).success).toBe(true)
    expect(eventDocumentSchema.safeParse({ title: "Map", id: QUESTION_ID }).success).toBe(true)
    expect(eventDocumentSchema.safeParse({ title: "Map" }).success).toBe(false)
    expect(eventDocumentSchema.safeParse({ title: " ", path: "org/map.pdf" }).success).toBe(false)
  })
})

describe("eventRepeatSchema", () => {
  it("ends on a date or after a number of events, not both", () => {
    expect(eventRepeatSchema.safeParse({ frequency: "weekly", count: 4 }).success).toBe(true)
    expect(eventRepeatSchema.safeParse({ frequency: "weekly", untilDate: "2026-12-31" }).success).toBe(true)
    expect(eventRepeatSchema.safeParse({ frequency: "weekly" }).success).toBe(false)
    expect(eventRepeatSchema.safeParse({ frequency: "weekly", count: 4, untilDate: "2026-12-31" }).success).toBe(false)
  })

  it("keeps a series between 2 and 52 events", () => {
    expect(eventRepeatSchema.safeParse({ frequency: "daily", count: 1 }).success).toBe(false)
    expect(eventRepeatSchema.safeParse({ frequency: "daily", count: 52 }).success).toBe(true)
    expect(eventRepeatSchema.safeParse({ frequency: "daily", count: 53 }).success).toBe(false)
    expect(eventRepeatSchema.safeParse({ frequency: "yearly", count: 2 }).success).toBe(false)
    expect(eventRepeatSchema.safeParse({ frequency: "daily", untilDate: "2026-02-30" }).success).toBe(false)
  })
})

describe("event extras", () => {
  it("treats a missing repeat as none and leaves missing lists out", () => {
    expect(eventCreateExtrasSchema.parse({})).toEqual({ repeat: null })
    expect(eventUpdateExtrasSchema.parse({ repeat: { frequency: "daily", count: 2 } })).toEqual({})
  })
})

describe("eventFileProblem", () => {
  it("checks each kind of file's type and size", () => {
    expect(eventFileProblem("cover", { name: "a.png", type: "image/png", size: 1000 })).toBeNull()
    expect(eventFileProblem("cover", { name: "a.gif", type: "image/gif", size: 1000 })).toBe(
      "Choose a JPEG, PNG or WebP image of 5 MB or less."
    )
    expect(eventFileProblem("cover", { name: "a.png", type: "image/png", size: 5 * 1024 * 1024 + 1 })).not.toBeNull()
    expect(eventFileProblem("waiver", { name: "a.pdf", type: "application/pdf", size: 1000 })).toBeNull()
    expect(eventFileProblem("waiver", { name: "a.png", type: "image/png", size: 1000 })).toBe(
      "Choose a PDF of 5 MB or less."
    )
    expect(
      eventFileProblem("document", {
        name: "a.docx",
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size: 10 * 1024 * 1024,
      })
    ).toBeNull()
    expect(eventFileProblem("document", { name: "a.pdf", type: "application/pdf", size: 0 })).not.toBeNull()
  })
})
