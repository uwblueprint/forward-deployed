import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockUpload, mockDiscard } = vi.hoisted(() => ({ mockUpload: vi.fn(), mockDiscard: vi.fn() }))
vi.mock("./eventFileUpload", () => ({ uploadEventFile: mockUpload, discardUpload: mockDiscard }))

import { documentErrors, documentsInput, EventDocumentsField, type DocumentDraft } from "./EventDocumentsField"

const saved: DocumentDraft = { key: "d1", id: "d1", title: "Parking map", size: 2.4 * 1024 * 1024, extension: "pdf" }
const added: DocumentDraft = { key: "n1", path: "org-1/new.docx", title: "Agenda", size: 4096, extension: "docx" }

beforeEach(() => vi.clearAllMocks())

describe("documentErrors and documentsInput", () => {
  it("needs a title and sends saved documents by id and new ones by path", () => {
    expect(documentErrors([{ ...saved, title: "  " }])).toEqual({ d1: "Enter the document's title" })
    expect(documentsInput([saved, { ...added, title: " Agenda " }])).toEqual([
      { id: "d1", title: "Parking map" },
      { path: "org-1/new.docx", title: "Agenda" },
    ])
  })
})

describe("EventDocumentsField", () => {
  it("lists documents with their type and size, and links saved ones", () => {
    render(<EventDocumentsField eventId="e1" documents={[saved, added]} onChange={vi.fn()} />)

    expect(screen.getByRole("textbox", { name: "Document 1 title" })).toHaveValue("Parking map")
    expect(screen.getByText("PDF · 2.4 MB")).toBeInTheDocument()
    expect(screen.getByText("Word · 4 KB")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open Parking map (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/events/e1/documents/d1"
    )
    expect(screen.getAllByRole("link")).toHaveLength(1)
  })

  it("uploads picked files and titles them from their names", async () => {
    mockUpload.mockResolvedValueOnce({ ok: true, path: "org-1/a.pdf" })
    mockUpload.mockResolvedValueOnce({ ok: false, message: "Choose a PDF, image or Word file of 10 MB or less." })
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventDocumentsField documents={[]} onChange={onChange} />)

    expect(screen.getByRole("button", { name: "Attach Documents" })).toHaveAccessibleDescription(
      "PDF, image or Word file, up to 10 MB each."
    )
    await user.upload(screen.getByLabelText("Document files"), [
      new File(["x"], "Volunteer handbook.pdf", { type: "application/pdf" }),
      new File(["x"], "huge.pdf", { type: "application/pdf" }),
    ])

    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ path: "org-1/a.pdf", title: "Volunteer handbook", extension: "pdf", size: 1 }),
    ])
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "huge.pdf: Choose a PDF, image or Word file of 10 MB or less."
    )
  })

  it("discards a new upload when removed, and leaves a saved one for the save", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventDocumentsField documents={[saved, added]} onChange={onChange} />)

    await user.click(screen.getByRole("button", { name: "Remove Agenda" }))
    expect(mockDiscard).toHaveBeenCalledWith("document", "org-1/new.docx")
    expect(onChange).toHaveBeenLastCalledWith([saved])

    await user.click(screen.getByRole("button", { name: "Remove Parking map" }))
    expect(mockDiscard).toHaveBeenCalledTimes(1)
  })

  it("renames a document and shows its row error", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventDocumentsField documents={[saved]} errors={{ d1: "Enter the document's title" }} onChange={onChange} />)

    const title = screen.getByRole("textbox", { name: "Document 1 title" })
    expect(title).toHaveAccessibleDescription("Enter the document's title")
    await user.type(title, "!")
    expect(onChange).toHaveBeenLastCalledWith([{ ...saved, title: "Parking map!" }])
  })
})
