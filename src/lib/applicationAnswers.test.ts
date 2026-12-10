import { describe, expect, it } from "vitest"

import {
  answeredQuestionIds,
  formatAnswer,
  labelAnswers,
  questionSnapshot,
  responsesObject,
  withQuestionDescriptions,
} from "./applicationAnswers"

const Q1 = "aaaaaaaa-0000-4000-8000-000000000001"
const Q2 = "aaaaaaaa-0000-4000-8000-000000000002"

describe("application answers", () => {
  it("reads the saved questions, skipping anything malformed", () => {
    expect(
      questionSnapshot([
        { id: Q1, field_name: "Why us?", field_type: "textarea" },
        { id: Q2, field_name: 3, field_type: "text" },
        "junk",
      ])
    ).toEqual([{ id: Q1, field_name: "Why us?", field_type: "textarea" }])
    expect(questionSnapshot(null)).toEqual([])
  })

  it("labels each question's answer in order, with null for a blank one", () => {
    const responses = responsesObject({ [Q1]: "To help", stray: "x" })
    expect(answeredQuestionIds(responses)).toEqual([Q1])
    expect(
      labelAnswers(
        [
          { id: Q1, field_name: "Why us?", field_type: "textarea" },
          { id: Q2, field_name: "Drive?", field_type: "checkbox" },
        ],
        responses
      )
    ).toEqual([
      { questionId: Q1, question: "Why us?", fieldType: "textarea", answer: "To help" },
      { questionId: Q2, question: "Drive?", fieldType: "checkbox", answer: null },
    ])
    expect(responsesObject(["not", "an", "object"])).toEqual({})
  })

  it("writes an answer as text", () => {
    expect(formatAnswer(true)).toBe("Yes")
    expect(formatAnswer(false)).toBe("No")
    expect(formatAnswer(["English", "French"])).toBe("English, French")
    expect(formatAnswer(4)).toBe("4")
    expect(formatAnswer(null)).toBe("No answer")
    expect(formatAnswer("")).toBe("No answer")
    expect(formatAnswer([])).toBe("No answer")
  })
})

describe("withQuestionDescriptions", () => {
  it("adds each question's current helper text, trimmed, and none for a question that has none or is gone", () => {
    const answers = [
      { questionId: "q1", question: "Why?", fieldType: "text", answer: "Because" },
      { questionId: "q2", question: "Drive?", fieldType: "checkbox", answer: true },
      { questionId: "q3", question: "Removed", fieldType: "text", answer: "x" },
    ]

    expect(
      withQuestionDescriptions(answers, [
        { id: "q1", description: " Optional. " },
        { id: "q2", description: "  " },
      ]).map((answer) => answer.description)
    ).toEqual(["Optional.", null, null])
  })
})
