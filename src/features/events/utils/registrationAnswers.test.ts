import { describe, expect, it } from "vitest"

import { registrationAnswers } from "./registrationAnswers"

const questions = [
  { id: "q1", field_name: "Dietary needs", field_type: "text" },
  { id: "q2", field_name: "Has a car", field_type: "checkbox" },
  { id: "q3", field_name: "Shifts", field_type: "multiselect" },
  { id: "q4", field_name: "Anything else?", field_type: "textarea" },
]

describe("registrationAnswers", () => {
  it("labels each answer with the question as it was asked, in order", () => {
    expect(
      registrationAnswers({
        questions,
        custom_responses: { q1: "Vegetarian", q2: true, q3: ["Morning", "Evening"], q4: "  " },
      })
    ).toEqual([
      { questionId: "q1", question: "Dietary needs", answer: "Vegetarian" },
      { questionId: "q2", question: "Has a car", answer: "Yes" },
      { questionId: "q3", question: "Shifts", answer: "Morning, Evening" },
      { questionId: "q4", question: "Anything else?", answer: null },
    ])
  })

  it("treats missing, false and empty answers sensibly", () => {
    expect(registrationAnswers({ questions, custom_responses: { q2: false, q3: [] } }).map((a) => a.answer)).toEqual([
      null,
      "No",
      null,
      null,
    ])
  })

  it("ignores answers to questions that weren't asked and malformed snapshots", () => {
    expect(registrationAnswers({ questions: [], custom_responses: { q1: "Vegetarian" } })).toEqual([])
    expect(registrationAnswers({ questions: [{ id: 1 }, "x", null], custom_responses: {} })).toEqual([])
    expect(registrationAnswers({ questions: [questions[0]], custom_responses: null as never })).toEqual([
      { questionId: "q1", question: "Dietary needs", answer: null },
    ])
  })
})

describe("registrationAnswers with file questions", () => {
  const asked = [{ id: "q9", field_name: "Police check", field_type: "file" }]

  it("marks an uploaded file and says what kind it is, without exposing the stored path", () => {
    expect(registrationAnswers({ questions: asked, custom_responses: { q9: "v1/3f2b.pdf" } })).toEqual([
      { questionId: "q9", question: "Police check", answer: "PDF file", isFile: true },
    ])
    expect(registrationAnswers({ questions: asked, custom_responses: { q9: "v1/noext" } })[0].answer).toBe("Uploaded file")
  })

  it("treats a missing upload as no answer", () => {
    expect(registrationAnswers({ questions: asked, custom_responses: { q9: "  " } })).toEqual([
      { questionId: "q9", question: "Police check", answer: null },
    ])
  })
})
