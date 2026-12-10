import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { RegistrationDetailsDialog, RegistrationStatusChip } from "./RegistrationDetailsDialog"
import { testRegistration } from "./testRegistration"

describe("RegistrationStatusChip", () => {
  it("names a waiting sign-up by how the event takes them", () => {
    const pending = { status: "pending", attendance_status: null } as const
    const { rerender } = render(<RegistrationStatusChip registration={pending} />)
    expect(screen.getByText("Pending review")).toBeInTheDocument()
    rerender(<RegistrationStatusChip registration={pending} requiresApproval={false} />)
    expect(screen.getByText("On waitlist")).toBeInTheDocument()
  })
})

describe("RegistrationDetailsDialog", () => {
  it("shows the role and links an uploaded file through the staff file link", () => {
    const registration = testRegistration("r1", "Morgan", {
      custom_responses: { q1: "v-r1/photo.png", q2: "" },
      questions: [
        { id: "q1", field_name: "Photo ID", field_type: "file", options: [], required: true },
        { id: "q2", field_name: "Notes", field_type: "text", options: [], required: false },
      ],
    })
    render(<RegistrationDetailsDialog registration={registration} roleName="Setup" onClose={vi.fn()} />)
    const dialog = screen.getByRole("dialog", { name: "Registration details" })
    expect(within(dialog).getByText("Role").nextElementSibling).toHaveTextContent("Setup")
    expect(within(dialog).getByRole("link", { name: 'Download PNG file for "Photo ID"' })).toHaveAttribute(
      "href",
      "/admin/events/e1/registrations/r1/files/q1"
    )
    expect(within(dialog).getByText("No answer")).toBeInTheDocument()
  })

  it("leaves the role out when the event has no roles", () => {
    render(<RegistrationDetailsDialog registration={testRegistration("r1", "Morgan")} onClose={vi.fn()} />)
    expect(screen.queryByText("Role")).not.toBeInTheDocument()
  })
})
