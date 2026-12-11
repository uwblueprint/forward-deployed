import { useState } from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { SettingsIcon } from "lucide-react"
import { describe, expect, it } from "vitest"

import { Button } from "./button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "./dialog"

describe("Dialog", () => {
  it("opens from its trigger as a named, described modal dialog and closes with its X", async () => {
    const user = userEvent.setup()
    render(
      <Dialog>
        <DialogTrigger render={<Button />}>Revoke</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke the invite?</DialogTitle>
            <DialogDescription>They won&apos;t be able to use this link.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button>Revoke invite</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )

    await user.click(screen.getByRole("button", { name: "Revoke" }))
    const dialog = await screen.findByRole("dialog", { name: "Revoke the invite?" })
    expect(dialog).toHaveAccessibleDescription("They won't be able to use this link.")

    await user.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("can drop the X and close from a footer button or Escape", async () => {
    const user = userEvent.setup()
    function Confirm() {
      const [open, setOpen] = useState(true)
      return (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent showCloseButton={false}>
            <DialogTitle>Cancel your registration?</DialogTitle>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )
    }
    render(<Confirm />)

    await screen.findByRole("dialog", { name: "Cancel your registration?" })
    expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1)
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })
})

describe("Modal layout", () => {
  function Settings({ size }: { size?: "default" | "compact" }) {
    return (
      <Dialog defaultOpen>
        <ModalContent size={size}>
          <ModalHeader icon={<SettingsIcon />}>
            <ModalTitle>Settings</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <label>
              Display name <input />
            </label>
          </ModalBody>
          <ModalFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button>Save changes</Button>
          </ModalFooter>
        </ModalContent>
      </Dialog>
    )
  }

  it("is a dialog named by the heading title, with the body and footer inside it", async () => {
    render(<Settings />)

    const dialog = await screen.findByRole("dialog", { name: "Settings" })
    expect(dialog).toContainElement(screen.getByRole("textbox", { name: "Display name" }))
    expect(dialog).toContainElement(screen.getByRole("button", { name: "Save changes" }))
  })

  it("closes from the heading's close button", async () => {
    const user = userEvent.setup()
    render(<Settings size="compact" />)

    await screen.findByRole("dialog", { name: "Settings" })
    await user.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("closes from a footer button", async () => {
    const user = userEvent.setup()
    render(<Settings />)

    await screen.findByRole("dialog", { name: "Settings" })
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("can leave the close button out of the heading", async () => {
    render(
      <Dialog defaultOpen>
        <ModalContent>
          <ModalHeader showCloseButton={false}>
            <ModalTitle>Saving</ModalTitle>
          </ModalHeader>
        </ModalContent>
      </Dialog>
    )

    await screen.findByRole("dialog", { name: "Saving" })
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument()
  })
})
