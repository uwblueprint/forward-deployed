import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Toaster, toast } from "./toast"

afterEach(() => {
  act(() => toast.dismiss())
})

function toastNamed(title: string) {
  return screen.getByRole("dialog", { name: title })
}

// Base UI keeps a toast's buttons out of the announcement until the stack is expanded
// (hovered, or entered with F6), so reach them the way a user would.
async function expand(user: ReturnType<typeof userEvent.setup>) {
  await user.hover(screen.getByRole("region", { name: "Notifications" }))
}

describe("toast", () => {
  it("renders nothing but an empty Notifications region until a toast is raised", () => {
    render(<Toaster />)
    const region = screen.getByRole("region", { name: "Notifications" })
    expect(region).toBeEmptyDOMElement()
  })

  it("shows a raised toast with its title and description, labelled by both", async () => {
    render(<Toaster />)
    act(() => {
      toast.success("Submission success!", { description: "Your submission was successful." })
    })

    const item = await screen.findByRole("dialog", { name: "Submission success!" })
    expect(item).toHaveAccessibleDescription("Your submission was successful.")
    expect(within(screen.getByRole("region", { name: "Notifications" })).getByText("Submission success!")).toBeInTheDocument()
  })

  it("closes from its close button", async () => {
    const user = userEvent.setup()
    render(<Toaster />)
    act(() => {
      toast({ title: "Your submission is pending", timeout: 0 })
    })

    await expand(user)
    await user.click(within(toastNamed("Your submission is pending")).getByRole("button", { name: "Dismiss notification" }))
    await waitFor(() => expect(screen.queryByText("Your submission is pending")).not.toBeInTheDocument())
  })

  it("runs the action and then closes; cancel just closes", async () => {
    const user = userEvent.setup()
    const onContinue = vi.fn()
    const onCancel = vi.fn()
    render(<Toaster />)
    act(() => {
      toast({
        title: "Leave this page?",
        timeout: 0,
        action: { label: "Continue", onClick: onContinue },
        cancel: { label: "Cancel", onClick: onCancel },
      })
    })

    await expand(user)
    await user.click(within(toastNamed("Leave this page?")).getByRole("button", { name: "Continue" }))
    expect(onContinue).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByText("Leave this page?")).not.toBeInTheDocument())

    act(() => {
      toast({ title: "Leave this page?", timeout: 0, cancel: { label: "Cancel", onClick: onCancel } })
    })
    await expand(user)
    await user.click(within(toastNamed("Leave this page?")).getByRole("button", { name: "Cancel" }))
    expect(onCancel).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByText("Leave this page?")).not.toBeInTheDocument())
  })

  it("lets the keyboard reach its buttons with F6", async () => {
    const user = userEvent.setup()
    render(<Toaster />)
    act(() => {
      toast({ title: "Your submission is pending", timeout: 0 })
    })

    await user.keyboard("{F6}")
    expect(screen.getByRole("region", { name: "Notifications" })).toHaveFocus()
    expect(within(toastNamed("Your submission is pending")).getByRole("button", { name: "Dismiss notification" })).toBeInTheDocument()
  })

  it("announces an error at once", async () => {
    render(<Toaster />)
    act(() => {
      toast.error("Submission failed", { description: "Your submission failed" })
    })
    expect(await screen.findByRole("alert")).toHaveTextContent("Submission failed")
  })
})
