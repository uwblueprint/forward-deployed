import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import { EventQuestionsEditor, questionErrors, questionInput, type QuestionDraft } from "./EventQuestionsEditor"

const SAVED_ID = "50000000-0000-4000-8000-000000000001"
const size: QuestionDraft = {
  key: "q1",
  id: SAVED_ID,
  fieldName: "Shirt size?",
  fieldType: "select",
  required: true,
  description: "",
  options: ["S", "M"],
}
const diet: QuestionDraft = {
  key: "q2",
  fieldName: "Dietary needs?",
  fieldType: "text",
  required: false,
  description: "Tell us about allergies",
  options: [],
}

function Editor({ initial = [] as QuestionDraft[], onChange = vi.fn() }) {
  const [questions, setQuestions] = useState(initial)
  return (
    <EventQuestionsEditor
      questions={questions}
      onChange={(next) => {
        setQuestions(next)
        onChange(next)
      }}
    />
  )
}

describe("questionErrors and questionInput", () => {
  it("uses the server's rules", () => {
    expect(questionErrors([size, diet])).toEqual({})
    expect(questionErrors([{ ...diet, fieldName: " " }])).toEqual({ q2: { fieldName: "Enter the question" } })
    expect(questionErrors([{ ...size, options: [] }])).toEqual({ q1: { options: "Add at least one option" } })
  })

  it("drops options for types that don't have them", () => {
    expect(questionInput({ ...diet, options: ["left over"] })).toEqual({
      fieldName: "Dietary needs?",
      fieldType: "text",
      required: false,
      description: "Tell us about allergies",
      options: [],
    })
    expect(questionInput(size)).toMatchObject({ id: SAVED_ID, options: ["S", "M"] })
  })
})

describe("EventQuestionsEditor", () => {
  it("shows each question with its type, helper text, options and Required switch", () => {
    render(<Editor initial={[size, diet]} />)
    const first = screen.getByRole("listitem", { name: "Question 1" })
    expect(within(first).getByRole("combobox", { name: "Question 1 type" })).toHaveTextContent("Single-select")
    expect(within(first).getByRole("textbox", { name: "Question 1" })).toHaveValue("Shirt size?")
    expect(within(first).getByRole("textbox", { name: "Question 1 option 2" })).toHaveValue("M")
    expect(within(first).getByRole("switch", { name: "Required" })).toHaveAttribute("aria-checked", "true")
    const second = screen.getByRole("listitem", { name: "Question 2" })
    expect(within(second).getByRole("textbox", { name: "Question 2 helper text" })).toHaveValue(
      "Tell us about allergies"
    )
    expect(within(second).queryByRole("group", { name: "Options" })).not.toBeInTheDocument()
  })

  it("adds a question and switches it to a file upload", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Editor onChange={onChange} />)
    expect(screen.getByText("No questions for this event yet.")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Add question" }))
    await user.click(screen.getByRole("combobox", { name: "Question 1 type" }))
    for (const name of ["Short Answer", "Long Answer", "Single-select", "Multi-select", "File upload"]) {
      expect(await screen.findByRole("option", { name })).toBeInTheDocument()
    }
    await user.click(screen.getByRole("option", { name: "File upload" }))
    expect(screen.getByText("Volunteers attach a PDF or an image of 5 MB or less.")).toBeInTheDocument()
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ fieldType: "file" })])
  })

  it("adds options, and Enter in an option adds the next", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Editor initial={[{ ...size, options: [] }]} onChange={onChange} />)

    await user.click(screen.getByRole("button", { name: "Add option" }))
    await user.type(screen.getByRole("textbox", { name: "Question 1 option 1" }), "Small{Enter}")
    expect(screen.getByRole("textbox", { name: "Question 1 option 2" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Remove option 1, Small" }))
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ options: [""] })])
  })

  it("reorders and removes questions", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Editor initial={[size, diet]} onChange={onChange} />)

    expect(screen.getByRole("button", { name: "Move question 2 down" })).toBeDisabled()
    await user.click(screen.getByRole("button", { name: "Move question 1 down" }))
    expect(onChange).toHaveBeenLastCalledWith([diet, size])
    await user.click(screen.getByRole("button", { name: "Remove question 1" }))
    expect(onChange).toHaveBeenLastCalledWith([size])
  })
})
