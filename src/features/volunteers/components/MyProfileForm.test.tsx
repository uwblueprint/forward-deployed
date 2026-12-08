import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mockUpdateName = vi.fn()
const mockUpdateDetails = vi.fn()
const mockRefresh = vi.fn()

vi.mock("../api/actions", () => ({
  updateUserNameAction: (...args: unknown[]) => mockUpdateName(...args),
  updateMyOnboardingDetailsAction: (...args: unknown[]) => mockUpdateDetails(...args),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))

import type { MyProfile } from "../api/myProfile"
import { MyProfileForm } from "./MyProfileForm"

const profile: MyProfile = {
  userId: "user-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  details: { phone: "519-555-0101", location: "Waterloo", availability: [{ weekday: "monday", shift: "morning" }] },
}

beforeEach(() => {
  vi.clearAllMocks()
  mockUpdateName.mockResolvedValue({ ok: true, data: { firstName: "Ada", lastName: "Byron" } })
  mockUpdateDetails.mockResolvedValue({ ok: true, data: { id: "v1" } })
})

describe("MyProfileForm", () => {
  it("saves the name and details, and shows the email as read-only", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly")
    await user.clear(screen.getByLabelText("Last name"))
    await user.type(screen.getByLabelText("Last name"), "Byron")
    await user.clear(screen.getByLabelText("Location"))
    await user.type(screen.getByLabelText("Location"), "Kitchener")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved."))
    expect(mockUpdateName).toHaveBeenCalledWith("user-1", { firstName: "Ada", lastName: "Byron" })
    expect(mockUpdateDetails).toHaveBeenCalledWith({
      phone: "519-555-0101",
      location: "Kitchener",
      availability: [{ weekday: "monday", shift: "morning" }],
    })
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("stops on an invalid field without calling the server", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    await user.clear(screen.getByLabelText("First name"))
    await user.clear(screen.getByLabelText("Phone"))
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(screen.getByText("First name is required")).toBeInTheDocument()
    expect(screen.getByText("Enter a valid phone number")).toBeInTheDocument()
    expect(mockUpdateName).not.toHaveBeenCalled()
    expect(mockUpdateDetails).not.toHaveBeenCalled()
  })

  it("offers only the name before onboarding", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={{ ...profile, details: null }} />)

    expect(screen.queryByLabelText("Phone")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(mockUpdateName).toHaveBeenCalled())
    expect(mockUpdateDetails).not.toHaveBeenCalled()
  })

  it("says so when the session has expired, and does not claim it saved", async () => {
    mockUpdateDetails.mockResolvedValue({ ok: false, error: { type: "unauthenticated" } })
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Your session has expired")
    expect(screen.getByRole("status")).toHaveTextContent("")
    expect(mockRefresh).not.toHaveBeenCalled()
  })
})
