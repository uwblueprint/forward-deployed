import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockDelete, mockReplace, mockRefresh, mockToastSuccess, mockClearDrafts } = vi.hoisted(() => ({
  mockDelete: vi.fn(),
  mockReplace: vi.fn(),
  mockRefresh: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockClearDrafts: vi.fn(),
}))

vi.mock("../api/actions", () => ({ deleteMyAccountAction: (...args: unknown[]) => mockDelete(...args) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mockReplace, refresh: mockRefresh }) }))
vi.mock("@/components/ui/toast", () => ({ toast: { success: (...args: unknown[]) => mockToastSuccess(...args) } }))
vi.mock("@/components/common/forms", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/common/forms")>()),
  clearAllDrafts: () => mockClearDrafts(),
}))

import { AccountSettings } from "./AccountSettings"

beforeEach(() => {
  vi.clearAllMocks()
  mockDelete.mockResolvedValue({ ok: true, data: null })
})

async function openConfirmation() {
  const user = userEvent.setup()
  render(<AccountSettings canDeleteAccount />)
  await user.click(screen.getByRole("button", { name: "Delete" }))
  return user
}

describe("AccountSettings", () => {
  it("deletes only once DELETE is typed, then signs out to the sign-in page with a notice", async () => {
    const user = await openConfirmation()

    expect(screen.getByRole("dialog", { name: "Delete your account?" })).toBeInTheDocument()
    const confirm = screen.getByRole("button", { name: "Delete account" })
    expect(confirm).toBeDisabled()
    await user.type(screen.getByLabelText("Type DELETE to confirm"), "delete")
    expect(confirm).toBeDisabled()
    await user.clear(screen.getByLabelText("Type DELETE to confirm"))
    await user.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE")
    await user.click(confirm)

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"))
    expect(mockDelete).toHaveBeenCalledWith("DELETE")
    expect(mockClearDrafts).toHaveBeenCalled()
    expect(mockToastSuccess).toHaveBeenCalledWith("Account deleted", expect.anything())
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("keeps the account when the volunteer backs out", async () => {
    const user = await openConfirmation()

    await user.click(screen.getByRole("button", { name: "Keep account" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(mockDelete).not.toHaveBeenCalled()
  })

  it("says why the server refused, and stays put", async () => {
    mockDelete.mockResolvedValue({ ok: false, error: { type: "forbidden" } })
    const user = await openConfirmation()

    await user.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE")
    await user.click(screen.getByRole("button", { name: "Delete account" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Admins and managers can't delete their own account.")
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it("shows staff a note instead of the button", () => {
    render(<AccountSettings canDeleteAccount={false} />)

    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()
    expect(screen.getByText("Admins and managers can't delete their own account here.")).toBeInTheDocument()
  })
})
