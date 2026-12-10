import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockUpload, mockDiscard } = vi.hoisted(() => ({ mockUpload: vi.fn(), mockDiscard: vi.fn() }))
vi.mock("./eventFileUpload", () => ({ uploadEventFile: mockUpload, discardUpload: mockDiscard }))

import { EventCoverField } from "./EventCoverField"

const png = () => new File(["x"], "cover.png", { type: "image/png" })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon")
})

describe("EventCoverField", () => {
  it("offers an upload when there is no cover", async () => {
    mockUpload.mockResolvedValue({ ok: true, path: "org-1/new.png" })
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventCoverField value={null} savedValue={null} onChange={onChange} />)

    expect(screen.getByRole("button", { name: "Upload" })).toHaveAccessibleDescription(
      "Cover image: JPEG, PNG or WebP, up to 5 MB."
    )
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
    await user.upload(screen.getByLabelText("Cover image file"), png())
    expect(mockUpload).toHaveBeenCalledWith("cover", expect.any(File))
    expect(onChange).toHaveBeenCalledWith("org-1/new.png")
  })

  it("shows the cover with Replace and Remove", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventCoverField value="org-1/saved.png" savedValue="org-1/saved.png" onChange={onChange} />)

    expect(screen.getByRole("img", { name: "Event cover" })).toHaveAttribute(
      "src",
      "http://127.0.0.1:54321/storage/v1/object/public/event-covers/org-1/saved.png"
    )
    expect(screen.getByRole("button", { name: "Replace cover" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Remove cover" }))
    expect(onChange).toHaveBeenCalledWith(null)
    // The saved cover stays until the form is saved.
    expect(mockDiscard).not.toHaveBeenCalled()
  })

  it("deletes an unsaved upload it replaces", async () => {
    mockUpload.mockResolvedValue({ ok: true, path: "org-1/second.png" })
    const user = userEvent.setup()
    render(<EventCoverField value="org-1/first.png" savedValue={null} onChange={vi.fn()} />)
    await user.upload(screen.getByLabelText("Cover image file"), png())
    expect(mockDiscard).toHaveBeenCalledWith("cover", "org-1/first.png")
  })

  it("shows why an upload failed and tells the form while it uploads", async () => {
    let finish: (value: unknown) => void = () => {}
    mockUpload.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const onUploadingChange = vi.fn()
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventCoverField value={null} savedValue={null} onChange={onChange} onUploadingChange={onUploadingChange} />)

    await user.upload(screen.getByLabelText("Cover image file"), png())
    expect(screen.getByRole("button", { name: "Uploading…" })).toBeDisabled()
    expect(onUploadingChange).toHaveBeenLastCalledWith(true)
    finish({ ok: false, message: "Choose a JPEG, PNG or WebP image of 5 MB or less." })
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a JPEG, PNG or WebP image of 5 MB or less.")
    expect(onUploadingChange).toHaveBeenLastCalledWith(false)
    expect(onChange).not.toHaveBeenCalled()
  })
})
