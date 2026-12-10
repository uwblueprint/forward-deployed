import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Maximize2Icon, PartyPopperIcon } from "lucide-react"
import { describe, expect, it } from "vitest"

import { Button } from "./button"
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet"

function CreateEvent({ size }: { size?: "lg" | "sm" }) {
  return (
    <Sheet>
      <SheetTrigger render={<Button />}>New event</SheetTrigger>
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
          <SheetDescription>Fill in the details.</SheetDescription>
          <label>
            Event name <input />
          </label>
        </SheetBody>
        <SheetFooter>
          <SheetClose render={<Button variant="outline" size="lg" />}>Cancel</SheetClose>
          <Button size="lg">Create</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

describe("Sheet", () => {
  it("opens from its trigger as a named, described modal dialog holding the body and footer", async () => {
    const user = userEvent.setup()
    render(<CreateEvent />)

    await user.click(screen.getByRole("button", { name: "New event" }))
    const sheet = await screen.findByRole("dialog", { name: "Create event" })
    expect(sheet).toHaveAccessibleDescription("Fill in the details.")
    expect(sheet).toContainElement(screen.getByRole("textbox", { name: "Event name" }))
    expect(sheet).toContainElement(screen.getByRole("button", { name: "Expand" }))
    expect(sheet).toContainElement(screen.getByRole("button", { name: "Create" }))
  })

  it("closes from the header's close button and returns focus to the trigger", async () => {
    const user = userEvent.setup()
    render(<CreateEvent size="sm" />)
    const trigger = screen.getByRole("button", { name: "New event" })

    await user.click(trigger)
    await screen.findByRole("dialog", { name: "Create event" })
    await user.click(screen.getByRole("button", { name: "Close" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it("closes from the footer's Cancel and from Escape", async () => {
    const user = userEvent.setup()
    render(<CreateEvent />)

    await user.click(screen.getByRole("button", { name: "New event" }))
    await screen.findByRole("dialog", { name: "Create event" })
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    await user.click(screen.getByRole("button", { name: "New event" }))
    await screen.findByRole("dialog", { name: "Create event" })
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("can leave out the close button", async () => {
    render(
      <Sheet defaultOpen>
        <SheetContent>
          <SheetHeader showCloseButton={false}>
            <SheetTitle>Read only</SheetTitle>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    )

    await screen.findByRole("dialog", { name: "Read only" })
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument()
  })
})
