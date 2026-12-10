import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { CustomField } from "@/lib/customFieldAnswers"

import { CustomFieldQuestions } from "./CustomFieldQuestions"

function question(overrides: Partial<CustomField>): CustomField {
  return {
    id: "q1",
    organization_id: "org-1",
    entity_type: "application",
    event_id: null,
    field_name: "Why do you want to volunteer?",
    description: null,
    field_type: "textarea",
    required: true,
    options: [],
    position: 0,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  }
}

const QUESTIONS = [question({}), question({ id: "q2", field_name: "Anything else?", required: false, position: 1 })]

describe("CustomFieldQuestions", () => {
  it("marks required and optional questions by default", () => {
    render(<CustomFieldQuestions questions={QUESTIONS} values={{}} errors={{}} onChange={() => {}} />)

    expect(screen.getByText("(optional)")).toBeInTheDocument()
    expect(screen.getByText("*")).toBeInTheDocument()
    expect(screen.getAllByPlaceholderText("Type your answer here")).toHaveLength(2)
  })

  it("shows a question's helper line under it and describes the field with it", () => {
    render(
      <CustomFieldQuestions
        questions={[question({ description: "This will not affect your application." })]}
        values={{}}
        errors={{ q1: ["Why do you want to volunteer? is required"] }}
        onChange={() => {}}
      />
    )

    expect(screen.getByText("This will not affect your application.")).toBeInTheDocument()
    expect(screen.getByLabelText(/Why do you want to volunteer\?/)).toHaveAccessibleDescription(
      "This will not affect your application. Why do you want to volunteer? is required"
    )
  })

  it("can leave the markers out and use another placeholder, still telling assistive technology what is required", () => {
    render(
      <CustomFieldQuestions
        questions={QUESTIONS}
        values={{}}
        errors={{}}
        onChange={() => {}}
        showRequiredMarkers={false}
        textareaPlaceholder="Type your response here."
      />
    )

    expect(screen.queryByText("(optional)")).not.toBeInTheDocument()
    expect(screen.queryByText("*")).not.toBeInTheDocument()
    expect(screen.getByLabelText("Why do you want to volunteer?")).toHaveAttribute("aria-required", "true")
    expect(screen.getByLabelText("Anything else?")).toHaveAttribute("aria-required", "false")
    expect(screen.getAllByPlaceholderText("Type your response here.")).toHaveLength(2)
  })
})
