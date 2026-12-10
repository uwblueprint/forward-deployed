import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mockUpdateName = vi.fn()
const mockUpdateDetails = vi.fn()
const mockUpdateBio = vi.fn()
const mockUpdateNotifications = vi.fn()
const mockPrepareAvatar = vi.fn()
const mockSetAvatar = vi.fn()
const mockDeleteAccount = vi.fn()
const mockRefresh = vi.fn()
const mockUploadToSignedUrl = vi.fn()
const mockRemove = vi.fn()

vi.mock("../api/actions", () => ({
  updateUserNameAction: (...args: unknown[]) => mockUpdateName(...args),
  updateMyOnboardingDetailsAction: (...args: unknown[]) => mockUpdateDetails(...args),
  updateMyBioAction: (...args: unknown[]) => mockUpdateBio(...args),
  updateMyNotificationPreferencesAction: (...args: unknown[]) => mockUpdateNotifications(...args),
  prepareAvatarUploadAction: (...args: unknown[]) => mockPrepareAvatar(...args),
  setMyAvatarAction: (...args: unknown[]) => mockSetAvatar(...args),
  deleteMyAccountAction: (...args: unknown[]) => mockDeleteAccount(...args),
}))
vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => ({
    storage: {
      from: () => ({
        uploadToSignedUrl: (...args: unknown[]) => mockUploadToSignedUrl(...args),
        remove: (...args: unknown[]) => mockRemove(...args),
      }),
    },
  }),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh, replace: vi.fn() }) }))
vi.mock("@/components/ui/toast", () => ({ toast: { success: (...args: unknown[]) => mockToastSuccess(...args) } }))
const mockToastSuccess = vi.fn()

import type { MyProfile } from "../api/myProfile"
import { MyProfileForm, type MyProfileSettings } from "./MyProfileForm"

const profile: MyProfile = {
  userId: "user-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  details: { phone: "519-555-0101", location: "Waterloo", availability: [{ weekday: "monday", shift: "morning" }] },
}

const settings: MyProfileSettings = {
  avatarSrc: null,
  bio: "Here to help.",
  notifications: { email: true, text: false },
}

beforeEach(() => {
  vi.clearAllMocks()
  mockUpdateName.mockResolvedValue({ ok: true, data: { firstName: "Ada", lastName: "Byron" } })
  mockUpdateDetails.mockResolvedValue({ ok: true, data: { id: "v1" } })
  mockUpdateBio.mockImplementation(async (bio: string | null) => ({ ok: true, data: { bio } }))
  mockUpdateNotifications.mockImplementation(async (value: unknown) => ({ ok: true, data: value }))
  mockPrepareAvatar.mockResolvedValue({ ok: true, data: { path: "v1/new.png", token: "token-1" } })
  mockSetAvatar.mockImplementation(async (path: string | null) => ({ ok: true, data: { avatarPath: path } }))
  mockUploadToSignedUrl.mockResolvedValue({ data: {}, error: null })
  mockRemove.mockResolvedValue({ data: [], error: null })
  URL.createObjectURL = vi.fn(() => "blob:preview")
  URL.revokeObjectURL = vi.fn()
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

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalledWith("Changes saved", expect.anything()))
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

  it("sends only the part that changed", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    await user.clear(screen.getByLabelText("Last name"))
    await user.type(screen.getByLabelText("Last name"), "Byron")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled())
    expect(mockUpdateName).toHaveBeenCalledTimes(1)
    // Availability is replaced wholesale on the server, so it is left alone.
    expect(mockUpdateDetails).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(screen.getByRole("status")).toHaveTextContent("No changes to save.")
    expect(mockUpdateName).toHaveBeenCalledTimes(1)
  })

  it("lets a rename through when the stored details wouldn't validate", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={{ ...profile, details: { phone: "", location: "", availability: [] } }} />)

    await user.clear(screen.getByLabelText("Last name"))
    await user.type(screen.getByLabelText("Last name"), "Byron")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(mockUpdateName).toHaveBeenCalled())
    expect(screen.queryByText("Enter a valid phone number")).not.toBeInTheDocument()
  })

  it("says which part failed when the other was saved", async () => {
    mockUpdateDetails.mockResolvedValue({ ok: false, error: { type: "backend", message: "x" } })
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    await user.clear(screen.getByLabelText("Last name"))
    await user.type(screen.getByLabelText("Last name"), "Byron")
    await user.clear(screen.getByLabelText("Location"))
    await user.type(screen.getByLabelText("Location"), "Kitchener")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your phone, location and availability couldn't be saved; the rest was. Try again."
    )
    expect(mockToastSuccess).not.toHaveBeenCalled()
    // The saved name is picked up by the rest of the page.
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("clears \"No changes to save.\" once a field is edited again", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(screen.getByRole("status")).toHaveTextContent("No changes to save.")

    await user.type(screen.getByLabelText("Location"), "!")
    expect(screen.getByRole("status")).toHaveTextContent("")
  })

  it("offers only the name before onboarding", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={{ ...profile, details: null }} />)

    expect(screen.queryByLabelText("Phone")).not.toBeInTheDocument()
    await user.type(screen.getByLabelText("First name"), "h")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(mockUpdateName).toHaveBeenCalled())
    expect(mockUpdateDetails).not.toHaveBeenCalled()
  })

  it("says so when the session has expired, and does not claim it saved", async () => {
    mockUpdateDetails.mockResolvedValue({ ok: false, error: { type: "unauthenticated" } })
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    await user.type(screen.getByLabelText("Location"), " North")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Your session has expired")
    expect(mockToastSuccess).not.toHaveBeenCalled()
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it("lays out Figma's three tabs, with the full name as one labelled group", () => {
    render(<MyProfileForm profile={profile} />)

    expect(screen.getByRole("tablist", { name: "Settings sections" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Personal information" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("tab", { name: "Email notifications" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Account" })).toBeInTheDocument()
    const name = screen.getByRole("group", { name: "Full name" })
    expect(within(name).getByLabelText("First name")).toHaveValue("Ada")
    expect(within(name).getByLabelText("Last name")).toHaveValue("Lovelace")
  })

  it("moves between its stacked tabs with the up and down arrows", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    expect(screen.getByRole("tablist", { name: "Settings sections" })).toHaveAttribute("aria-orientation", "vertical")
    await user.click(screen.getByRole("tab", { name: "Personal information" }))
    await user.keyboard("{ArrowDown}")
    expect(screen.getByRole("tab", { name: "Email notifications" })).toHaveFocus()
    await user.keyboard("{Enter}")
    expect(screen.getByRole("tab", { name: "Email notifications" })).toHaveAttribute("aria-selected", "true")
  })

  it("links Contact support only when there is an address to write to", () => {
    const { rerender } = render(<MyProfileForm profile={profile} />)
    expect(screen.queryByRole("link", { name: "Contact support" })).not.toBeInTheDocument()
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
      "Your email is how you sign in, so it can't be changed here."
    )

    rerender(<MyProfileForm profile={profile} contactEmail="help@example.org" />)
    expect(screen.getByRole("link", { name: "Contact support" })).toHaveAttribute("href", "mailto:help@example.org")
  })

  it("puts back the saved values on Cancel", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} />)

    const cancel = screen.getByRole("button", { name: "Cancel" })
    expect(cancel).toBeDisabled()
    await user.clear(screen.getByLabelText("Location"))
    await user.type(screen.getByLabelText("Location"), "Kitchener")
    await user.click(cancel)

    expect(screen.getByLabelText("Location")).toHaveValue("Waterloo")
    expect(cancel).toBeDisabled()
    expect(mockUpdateDetails).not.toHaveBeenCalled()
  })

  it("asks a volunteer without a profile to finish their application", () => {
    render(<MyProfileForm profile={{ ...profile, details: null }} />)

    expect(screen.getByRole("link", { name: "finish your volunteer application" })).toHaveAttribute(
      "href",
      "/volunteers/onboarding"
    )
  })

  it("saves the bio with the rest, and counts its characters", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} settings={settings} />)

    const bio = screen.getByLabelText("Bio")
    expect(bio).toHaveValue("Here to help.")
    expect(screen.getByText("13/160")).toBeInTheDocument()
    await user.clear(bio)
    await user.type(bio, "Weekend helper")
    expect(screen.getByText("14/160")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalledWith("Changes saved", expect.anything()))
    expect(mockUpdateBio).toHaveBeenCalledWith("Weekend helper")
    expect(mockUpdateName).not.toHaveBeenCalled()
  })

  it("saves the notification switches from their own tab", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} settings={settings} />)

    await user.click(screen.getByRole("tab", { name: "Email notifications" }))
    const email = screen.getByRole("switch", { name: "Toggle email notifications?" })
    const text = screen.getByRole("switch", { name: "Toggle text notifications?" })
    expect(email).toHaveAttribute("aria-checked", "true")
    expect(text).toHaveAttribute("aria-checked", "false")
    expect(screen.getByText("Reminders aren't sent yet. Your choices are saved for when they start.")).toBeInTheDocument()

    await user.click(text)
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(mockUpdateNotifications).toHaveBeenCalledWith({ email: true, text: true }))
    expect(mockToastSuccess).toHaveBeenCalled()
  })

  it("previews a picked avatar, then uploads it on Save", async () => {
    const user = userEvent.setup()
    const { container } = render(<MyProfileForm profile={profile} settings={settings} />)

    const photo = new File(["png"], "me.png", { type: "image/png" })
    await user.upload(screen.getByTestId("avatar-input"), photo)
    // Nothing is sent until Save.
    expect(mockPrepareAvatar).not.toHaveBeenCalled()
    expect(container.querySelector('[data-slot="initials-avatar"]')).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(mockSetAvatar).toHaveBeenCalledWith("v1/new.png"))
    expect(mockPrepareAvatar).toHaveBeenCalledWith({ type: "image/png", size: 3 })
    expect(mockUploadToSignedUrl).toHaveBeenCalledWith("v1/new.png", "token-1", photo, { contentType: "image/png" })
    expect(mockToastSuccess).toHaveBeenCalled()
  })

  it("refuses an avatar that is too big, in the browser", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} settings={settings} />)

    await user.upload(
      screen.getByTestId("avatar-input"),
      new File([new Uint8Array(3 * 1024 * 1024)], "big.png", { type: "image/png" })
    )

    expect(screen.getByText("Choose an image of 2 MB or less")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(screen.getByRole("status")).toHaveTextContent("No changes to save.")
  })

  it("removes the saved avatar on Save", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} settings={{ ...settings, avatarSrc: "https://example.org/me.png" }} />)

    await user.click(screen.getByRole("button", { name: "Remove" }))
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(mockSetAvatar).toHaveBeenCalledWith(null))
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument()
  })

  it("removes an uploaded avatar the server then refuses, and says so", async () => {
    mockSetAvatar.mockResolvedValue({
      ok: false,
      error: { type: "validation", fieldErrors: { avatar: ["Choose a JPG, PNG or WebP image of 2 MB or less"] } },
    })
    const user = userEvent.setup()
    render(<MyProfileForm profile={profile} settings={settings} />)

    await user.upload(screen.getByTestId("avatar-input"), new File(["png"], "me.png", { type: "image/png" }))
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(await screen.findByText("Choose a JPG, PNG or WebP image of 2 MB or less")).toBeInTheDocument()
    expect(mockRemove).toHaveBeenCalledWith(["v1/new.png"])
    expect(mockToastSuccess).not.toHaveBeenCalled()
  })

  it("asks a volunteer without a profile to finish their application before notifications", async () => {
    const user = userEvent.setup()
    render(<MyProfileForm profile={{ ...profile, details: null }} />)

    expect(screen.queryByLabelText("Bio")).not.toBeInTheDocument()
    await user.click(screen.getByRole("tab", { name: "Email notifications" }))
    expect(screen.queryByRole("switch")).not.toBeInTheDocument()
    expect(screen.getByText(/Reminder settings are added when you/)).toBeInTheDocument()
  })

  it("offers Delete account to volunteers only", async () => {
    const user = userEvent.setup()
    const { rerender } = render(<MyProfileForm profile={profile} settings={settings} canDeleteAccount />)

    await user.click(screen.getByRole("tab", { name: "Account" }))
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument()

    rerender(<MyProfileForm profile={profile} settings={settings} canDeleteAccount={false} />)
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()
    expect(screen.getByText("Admins and managers can't delete their own account here.")).toBeInTheDocument()
  })
})
