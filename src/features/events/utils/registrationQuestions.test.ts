import { describe, expect, it } from "vitest"

import type { CustomField } from "@/lib/customFieldAnswers"

import {
  fileAnswerPaths,
  orderRegistrationQuestions,
  registrationFileProblem,
  validateRegistrationAnswers,
} from "./registrationQuestions"

function question(overrides: Partial<CustomField>): CustomField {
  return {
    id: "q1",
    organization_id: "org-1",
    entity_type: "registration",
    event_id: null,
    field_name: "Shirt size",
    field_type: "text",
    required: true,
    description: null,
    options: [],
    position: 0,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }
}

const OWN = "volunteer-1/11111111-2222-4333-8444-555555555555.pdf"

describe("orderRegistrationQuestions", () => {
  it("puts the organization's questions first, then the event's own, each by position", () => {
    const ordered = orderRegistrationQuestions([
      question({ id: "event-b", event_id: "e1", position: 1 }),
      question({ id: "org-b", position: 1 }),
      question({ id: "event-a", event_id: "e1", position: 0 }),
      question({ id: "org-a", position: 0 }),
    ])

    expect(ordered.map((q) => q.id)).toEqual(["org-a", "org-b", "event-a", "event-b"])
  })
})

describe("registrationFileProblem", () => {
  it.each([
    [{ type: "application/pdf", size: 1000 }, null],
    [{ type: "image/webp", size: 5 * 1024 * 1024 }, null],
    [{ type: "text/plain", size: 10 }, "Attach a PDF or an image (JPG, PNG or WebP)."],
    [{ type: "image/png", size: 0 }, "That file is empty. Choose another."],
    [{ type: "image/png", size: 5 * 1024 * 1024 + 1 }, "Attach a file of 5 MB or less."],
  ])("checks %o", (file, problem) => {
    expect(registrationFileProblem(file)).toBe(problem)
  })
})

describe("validateRegistrationAnswers", () => {
  const file = question({ id: "f1", field_name: "Police check", field_type: "file" })

  it("checks file answers beside the others", () => {
    expect(validateRegistrationAnswers([question({}), file], { q1: "M" })).toEqual({
      ok: false,
      fieldErrors: { f1: ["Police check is required"] },
    })
    expect(validateRegistrationAnswers([question({}), file], { q1: "M", f1: OWN }, "volunteer-1")).toEqual({
      ok: true,
      data: { q1: "M", f1: OWN },
    })
  })

  it("on the server, takes only a name generated in the volunteer's own folder", () => {
    for (const path of ["someone-else/11111111-2222-4333-8444-555555555555.pdf", "volunteer-1/../x.pdf", "volunteer-1/cv.pdf"]) {
      expect(validateRegistrationAnswers([file], { f1: path }, "volunteer-1")).toEqual({
        ok: false,
        fieldErrors: { f1: ["Police check has an invalid value"] },
      })
    }
  })

  it("lets an optional file question go unanswered", () => {
    expect(validateRegistrationAnswers([{ ...file, required: false }], {})).toEqual({ ok: true, data: {} })
  })
})

describe("fileAnswerPaths", () => {
  it("lists the paths given for file questions only", () => {
    const file = question({ id: "f1", field_type: "file" })
    expect(fileAnswerPaths([question({}), file], { q1: "M", f1: OWN })).toEqual([OWN])
    expect(fileAnswerPaths([file], null)).toEqual([])
  })
})
