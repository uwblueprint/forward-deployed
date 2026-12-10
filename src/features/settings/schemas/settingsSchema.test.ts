import { describe, expect, it } from "vitest"

import {
  CUSTOM_FIELD_TYPES,
  customFieldCreateSchema,
  customFieldOrderSchema,
  customFieldUpdateSchema,
  organizationSettingsSchema,
} from "./settingsSchema"

describe("organizationSettingsSchema", () => {
  const valid = { name: "Food Bank", defaultRejectionMessage: "Thanks", eventCategories: ["Tutoring"], skills: [] }

  it("trims text and turns a blank message into none", () => {
    expect(
      organizationSettingsSchema.parse({ ...valid, name: " Food Bank ", defaultRejectionMessage: "  ", eventCategories: [" Tutoring "] })
    ).toEqual({ name: "Food Bank", defaultRejectionMessage: null, eventCategories: ["Tutoring"], skills: [] })
  })

  it("accepts a missing message", () => {
    expect(organizationSettingsSchema.parse({ ...valid, defaultRejectionMessage: undefined }).defaultRejectionMessage).toBeNull()
  })

  it.each([
    ["a blank name", { name: "  " }, "name"],
    ["a blank category", { eventCategories: ["Tutoring", " "] }, "eventCategories"],
    ["the same category twice, ignoring case", { eventCategories: ["Tutoring", "tutoring"] }, "eventCategories"],
    ["a skill that isn't text", { skills: [3] }, "skills"],
    ["a message over 2000 characters", { defaultRejectionMessage: "x".repeat(2001) }, "defaultRejectionMessage"],
    ["a contact email that isn't one", { contactEmail: "volunteers at foodbank" }, "contactEmail"],
    ["a review time over 50 characters", { estimatedReviewTime: "x".repeat(51) }, "estimatedReviewTime"],
    ["a tagline over 300 characters", { onboardingTagline: "x".repeat(301) }, "onboardingTagline"],
    ["an auto-accept that isn't on or off", { autoAcceptApplications: "yes" }, "autoAcceptApplications"],
  ])("refuses %s", (_, change, field) => {
    const result = organizationSettingsSchema.safeParse({ ...valid, ...change })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path[0]).toBe(field)
  })

  it("trims the onboarding values and turns blank ones into none", () => {
    expect(
      organizationSettingsSchema.parse({
        ...valid,
        contactEmail: " hello@foodbank.org ",
        estimatedReviewTime: "  ",
        onboardingTagline: " We feed people. ",
        autoAcceptApplications: true,
      })
    ).toMatchObject({
      contactEmail: "hello@foodbank.org",
      estimatedReviewTime: null,
      onboardingTagline: "We feed people.",
      autoAcceptApplications: true,
    })
  })

  it("leaves onboarding values it wasn't sent alone", () => {
    const parsed = organizationSettingsSchema.parse(valid)
    expect(parsed.contactEmail).toBeUndefined()
    expect(parsed.estimatedReviewTime).toBeUndefined()
    expect(parsed.onboardingTagline).toBeUndefined()
    expect(parsed.autoAcceptApplications).toBeUndefined()
  })
})

describe("customFieldCreateSchema", () => {
  const base = { entityType: "application", fieldName: "Why?", required: false }

  it.each(CUSTOM_FIELD_TYPES.filter((type) => type !== "select" && type !== "multiselect"))(
    "accepts a %s question and drops any options",
    (fieldType) => {
      // A file question hangs off a registration; applications already take a resume.
      const entityType = fieldType === "file" ? "registration" : "application"
      expect(customFieldCreateSchema.parse({ ...base, entityType, fieldType, options: ["Left over"] }).options).toEqual([])
    }
  )

  it("keeps trimmed helper text, and turns a blank one into none", () => {
    expect(customFieldCreateSchema.parse({ ...base, fieldType: "text", description: " Optional. " }).description).toBe("Optional.")
    expect(customFieldCreateSchema.parse({ ...base, fieldType: "text", description: "  " }).description).toBeNull()
  })

  it("puts a question on one event, as a registration question", () => {
    const eventId = "11111111-1111-4111-8111-111111111111"
    expect(customFieldCreateSchema.parse({ ...base, entityType: "registration", fieldType: "text", eventId }).eventId).toBe(eventId)
  })

  it.each(["select", "multiselect"])("requires options for a %s question", (fieldType) => {
    const result = customFieldCreateSchema.safeParse({ ...base, fieldType, options: [] })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]).toMatchObject({ path: ["options"], message: "Add at least one option" })
  })

  it("keeps a select question's trimmed options", () => {
    expect(customFieldCreateSchema.parse({ ...base, fieldType: "select", options: [" S ", "M"] }).options).toEqual(["S", "M"])
  })

  it("defaults options to none", () => {
    expect(customFieldCreateSchema.parse({ ...base, fieldType: "text" }).options).toEqual([])
  })

  it.each([
    ["an unknown type", { fieldType: "photo" }, "fieldType"],
    ["a file question on an application", { fieldType: "file" }, "fieldType"],
    ["an unknown kind", { fieldType: "text", entityType: "event" }, "entityType"],
    ["a blank question", { fieldType: "text", fieldName: " " }, "fieldName"],
    ["helper text over 500 characters", { fieldType: "text", description: "x".repeat(501) }, "description"],
    ["an event's application question", { fieldType: "text", eventId: "11111111-1111-4111-8111-111111111111" }, "entityType"],
    ["an event id that isn't one", { fieldType: "text", entityType: "registration", eventId: "nope" }, "eventId"],
  ])("refuses %s", (_, change, field) => {
    const result = customFieldCreateSchema.safeParse({ ...base, ...change })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path[0]).toBe(field)
  })
})

describe("customFieldUpdateSchema", () => {
  it("doesn't change where a question is asked", () => {
    const parsed = customFieldUpdateSchema.parse({ fieldName: "Why?", fieldType: "text", required: true, entityType: "registration" })
    expect(parsed).not.toHaveProperty("entityType")
  })
})

describe("customFieldOrderSchema", () => {
  it("refuses an id that isn't one", () => {
    expect(customFieldOrderSchema.safeParse({ entityType: "application", ids: ["nope"] }).success).toBe(false)
  })
})
