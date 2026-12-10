import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { NoteThread, type NoteThreadEntry } from "./NoteThread"

const own: NoteThreadEntry = {
  id: "n2",
  body: "Called their reference",
  createdAt: "2026-11-12T20:40:00Z",
  authorName: "Amy Wang",
  isOwn: true,
}
const legacy: NoteThreadEntry = {
  id: "legacy-a1",
  body: "Great interview",
  createdAt: "2026-11-11T15:00:00Z",
  authorName: null,
  isOwn: false,
  legacy: true,
}

function setup(entries: NoteThreadEntry[] = [own, legacy]) {
  const onAdd = vi.fn()
  const onDelete = vi.fn()
  const user = userEvent.setup()
  const view = render(<NoteThread entries={entries} onAdd={onAdd} onDelete={onDelete} />)
  return { user, onAdd, onDelete, ...view }
}

const notes = () => within(screen.getByRole("list", { name: "Internal notes, newest first" })).getAllByRole("listitem")

describe("NoteThread", () => {
  it("lists the notes newest first with author and time, and says who can see them", () => {
    setup()

    expect(screen.getByText("Only admins see these.")).toBeInTheDocument()
    expect(notes()[0]).toHaveTextContent(/Amy Wang\s*Nov 12, 2026, 3:40\spm\s*Called their reference/)
    // An author whose account is gone.
    expect(notes()[1]).toHaveTextContent("Former member")
    expect(within(notes()[0]).getByText(/Nov 12, 2026/)).toHaveAttribute("datetime", own.createdAt)
  })

  it("adds a note to the top of the thread and clears the box", async () => {
    const { user, onAdd } = setup()
    onAdd.mockResolvedValue({
      ok: true,
      data: { id: "n3", body: "Second call went well", createdAt: "2026-11-13T15:00:00Z", authorName: "Amy Wang", isOwn: true },
    })

    const box = screen.getByRole("textbox", { name: "New internal note" })
    await user.type(box, "Second call went well")
    await user.click(screen.getByRole("button", { name: "Add note" }))

    expect(onAdd).toHaveBeenCalledWith("Second call went well")
    expect(await screen.findByText("Note added")).toBeInTheDocument()
    expect(notes()[0]).toHaveTextContent("Second call went well")
    expect(box).toHaveValue("")
  })

  it("asks for some text before adding, and shows why the server refused", async () => {
    const { user, onAdd } = setup([])

    expect(screen.getByText("No notes yet.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Add note" }))
    expect(screen.getByRole("alert")).toHaveTextContent("Write a note first")
    expect(screen.getByRole("textbox", { name: "New internal note" })).toHaveAccessibleDescription("Write a note first")
    expect(onAdd).not.toHaveBeenCalled()

    onAdd.mockResolvedValue({ ok: false, error: { type: "not-allowed" } })
    await user.type(screen.getByRole("textbox", { name: "New internal note" }), "Hi")
    await user.click(screen.getByRole("button", { name: "Add note" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Only admins can write internal notes")
    // The draft is kept so nothing typed is lost.
    expect(screen.getByRole("textbox", { name: "New internal note" })).toHaveValue("Hi")
  })

  it("deletes your own note after confirming, and never the old single note", async () => {
    const { user, onDelete } = setup()
    onDelete.mockResolvedValue({ ok: true, data: { id: "n2" } })

    expect(within(notes()[1]).queryByRole("button")).not.toBeInTheDocument()
    await user.click(within(notes()[0]).getByRole("button", { name: /^Delete your note from Nov 12, 2026/ }))
    const confirm = screen.getByRole("group", { name: "Delete this note?" })
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }))
    expect(onDelete).not.toHaveBeenCalled()

    await user.click(within(notes()[0]).getByRole("button", { name: /^Delete your note from Nov 12, 2026/ }))
    await user.click(within(screen.getByRole("group", { name: "Delete this note?" })).getByRole("button", { name: "Delete" }))

    expect(onDelete).toHaveBeenCalledWith("n2")
    expect(await screen.findByText("Note deleted")).toBeInTheDocument()
    expect(notes()).toHaveLength(1)
    expect(notes()[0]).toHaveTextContent("Great interview")
  })

  it("takes a fresh list from the server in place of its own", () => {
    const { rerender } = setup([own])
    rerender(<NoteThread entries={[legacy]} onAdd={vi.fn()} onDelete={vi.fn()} />)
    expect(notes()).toHaveLength(1)
    expect(notes()[0]).toHaveTextContent("Great interview")
  })
})
