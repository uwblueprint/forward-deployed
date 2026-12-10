import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PendingReviewTab } from "./PendingReviewTab"
import { testEvent } from "./testEvent"
import { testRegistration } from "./testRegistration"

const mockReview = vi.fn()
const mockSetRole = vi.fn()
const mockRefresh = vi.fn()
const mockToastSuccess = vi.fn()

vi.mock("../api/actions", () => ({
  reviewRegistrationsAction: (...args: unknown[]) => mockReview(...args),
  setRegistrationRoleAction: (...args: unknown[]) => mockSetRole(...args),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))
vi.mock("@/components/ui/toast", () => ({
  toast: { success: (...args: unknown[]) => mockToastSuccess(...args), error: vi.fn() },
}))

const event = testEvent({ id: "e1", requires_approval: true })
const roles = [{ id: "role-1", name: "Setup", spots: 2, filled: 2 }]
const priya = testRegistration("r1", "Priya", {
  status: "pending",
  role_id: "role-1",
  created_at: "2026-11-09T15:00:00.000Z",
  custom_responses: { q1: "v-r1/check.pdf", q2: "Mornings" },
  questions: [
    { id: "q1", field_name: "Police check", field_type: "file", options: [], required: true },
    { id: "q2", field_name: "Availability", field_type: "text", options: [], required: false },
  ],
})
const jo = testRegistration("r2", "Jo", { status: "pending", created_at: "2026-11-10T15:00:00.000Z" })
const rae = testRegistration("r3", "Rae", { status: "rejected" })
const signUps = [testRegistration("r0", "Morgan"), priya, jo, rae]

function renderTab(props: Partial<Parameters<typeof PendingReviewTab>[0]> = {}) {
  const onError = vi.fn()
  render(<PendingReviewTab event={event} registrations={signUps} roles={roles} onError={onError} {...props} />)
  return onError
}

beforeEach(() => {
  vi.clearAllMocks()
  mockReview.mockResolvedValue({ ok: true, data: { reviewed: ["r1"], failed: [] } })
})

describe("PendingReviewTab", () => {
  it("lists the sign-ups waiting for review, oldest first, with the date applied and role", () => {
    renderTab()
    expect(screen.getByText(/requires approval, so every sign-up waits here/)).toBeInTheDocument()
    const names = screen.getAllByRole("button", { name: /^(Priya|Jo|Rae|Morgan) Chen$/ }).map((b) => b.textContent)
    expect(names).toEqual(["Priya Chen", "Jo Chen"])
    expect(screen.getByRole("columnheader", { name: /Date Applied/ })).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "Role for Priya Chen" })).toHaveTextContent("Setup")
  })

  it("explains the waitlist when the event doesn't require approval", () => {
    renderTab({ event: { ...event, requires_approval: false, waitlist_enabled: true }, registrations: [] })
    expect(screen.getByText(/new sign-ups wait here. Accept them as spots open/)).toBeInTheDocument()
    expect(screen.getByText("No one is on the waitlist.")).toBeInTheDocument()
  })

  it("rejects one sign-up from its row menu", async () => {
    mockReview.mockResolvedValue({ ok: true, data: { reviewed: ["r2"], failed: [] } })
    const user = userEvent.setup()
    renderTab()
    await user.click(screen.getByRole("button", { name: "Actions for Jo Chen" }))
    await user.click(await screen.findByRole("menuitem", { name: "Reject" }))
    expect(mockReview).toHaveBeenCalledWith("e1", ["r2"], "reject")
    expect(mockToastSuccess).toHaveBeenCalledWith("Rejected Jo Chen.")
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("names each sign-up a bulk accept left waiting, and why", async () => {
    mockReview.mockResolvedValue({ ok: true, data: { reviewed: ["r2"], failed: [{ id: "r1", reason: "role-full" }] } })
    const user = userEvent.setup()
    const onError = renderTab()
    await user.click(screen.getByRole("checkbox", { name: "Select Priya Chen" }))
    await user.click(screen.getByRole("checkbox", { name: "Select Jo Chen" }))
    await user.click(screen.getByRole("button", { name: "Accept" }))

    expect(mockReview).toHaveBeenCalledWith("e1", ["r1", "r2"], "accept")
    expect(mockToastSuccess).toHaveBeenCalledWith("Accepted Jo Chen.")
    expect(onError).toHaveBeenLastCalledWith("Couldn't accept 1 of 2: Priya Chen (the Setup role is full).")
  })

  it("explains a refused review as a whole", async () => {
    mockReview.mockResolvedValue({ ok: false, error: { type: "event-closed", status: "cancelled" } })
    const user = userEvent.setup()
    const onError = renderTab()
    await user.click(screen.getByRole("checkbox", { name: "Select Jo Chen" }))
    await user.click(screen.getByRole("button", { name: "Reject" }))
    expect(onError).toHaveBeenLastCalledWith(expect.stringMatching(/cancelled/))
    expect(mockToastSuccess).not.toHaveBeenCalled()
  })

  it("reviews from a dialog with the answers, including a link to an uploaded file", async () => {
    mockReview.mockResolvedValue({ ok: true, data: { reviewed: [], failed: [{ id: "r1", reason: "full" }] } })
    const user = userEvent.setup()
    renderTab()
    await user.click(screen.getByRole("button", { name: "Priya Chen" }))
    const dialog = await screen.findByRole("dialog", { name: "Review registration" })
    expect(within(dialog).getByText("Pending review")).toBeInTheDocument()
    expect(within(dialog).getByText("Setup")).toBeInTheDocument()
    expect(within(dialog).getByText("Mornings")).toBeInTheDocument()
    expect(within(dialog).getByRole("link", { name: 'Download PDF file for "Police check"' })).toHaveAttribute(
      "href",
      "/admin/events/e1/registrations/r1/files/q1"
    )

    await user.click(within(dialog).getByRole("button", { name: "Accept" }))
    expect(mockReview).toHaveBeenCalledWith("e1", ["r1"], "accept")
    expect(await within(dialog).findByText("Couldn't accept Priya Chen: the event is full.")).toBeInTheDocument()
  })

  it("only offers Reject while the event isn't published", async () => {
    const user = userEvent.setup()
    renderTab({ event: { ...event, status: "draft" } })
    expect(screen.getByText("Publish this event to accept anyone.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Actions for Jo Chen" }))
    expect(await screen.findByRole("menuitem", { name: "Reject" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Accept" })).not.toBeInTheDocument()
  })

  it("shows rejected sign-ups through Filters, read-only", async () => {
    const user = userEvent.setup()
    renderTab()
    expect(screen.queryByText("Rae Chen")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /^Filters/ }))
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Rejected" }))
    const rae = await screen.findByRole("button", { name: "Rae Chen" })
    const row = rae.closest("tr")!
    expect(within(row).getByText("Rejected")).toBeInTheDocument()
    expect(within(row).getByRole("checkbox", { name: "Select Rae Chen" })).toHaveAttribute("aria-disabled", "true")
    expect(within(row).getByRole("combobox", { name: "Role for Rae Chen" })).toBeDisabled()

    await user.click(rae)
    const dialog = await screen.findByRole("dialog", { name: "Review registration" })
    expect(within(dialog).queryByRole("button", { name: "Accept" })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole("button", { name: "Reject" })).not.toBeInTheDocument()
  })
})
