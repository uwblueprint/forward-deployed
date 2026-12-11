import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Maximize2Icon, PartyPopperIcon } from "lucide-react"
import { useState } from "react"
import { describe, expect, it } from "vitest"

import { Button } from "./button"
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "./sheet"

function CreateEvent({ size }: { size?: "lg" | "sm" }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>New event</Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent size={size}>
          <SheetHeader
            icon={<PartyPopperIcon />}
            actions={
              <Button variant="outline" size="icon" aria-label="Expand">
                <Maximize2Icon aria-hidden />
              </Button>
            }
          >
            <SheetTitle>Create event</SheetTitle>
          </SheetHeader>
          <SheetBody fill="gradient">
            <label>
              Event name <input />
            </label>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  )
}

describe("Sheet", () => {
  it("opens as a named modal dialog holding the header's actions and the body", async () => {
    const user = userEvent.setup()
    render(<CreateEvent />)

    await user.click(screen.getByRole("button", { name: "New event" }))
    const sheet = await screen.findByRole("dialog", { name: "Create event" })
    expect(sheet).toContainElement(screen.getByRole("textbox", { name: "Event name" }))
    expect(sheet).toContainElement(screen.getByRole("button", { name: "Expand" }))
  })

  it("closes from the header's close button and returns focus to where it was", async () => {
    const user = userEvent.setup()
    render(<CreateEvent size="sm" />)
    const opener = screen.getByRole("button", { name: "New event" })

    await user.click(opener)
    await screen.findByRole("dialog", { name: "Create event" })
    await user.click(screen.getByRole("button", { name: "Close" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it("closes from Escape", async () => {
    const user = userEvent.setup()
    render(<CreateEvent />)

    await user.click(screen.getByRole("button", { name: "New event" }))
    await screen.findByRole("dialog", { name: "Create event" })
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })
})
