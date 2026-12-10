import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { MyProfile } from "../api/myProfile"
import { MyProfileForm } from "./MyProfileForm"
import { SettingsModal } from "./SettingsModal"

const mockBack = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ back: mockBack, refresh: vi.fn() }) }))
vi.mock("../api/actions", () => ({
  updateUserNameAction: vi.fn(),
  updateMyOnboardingDetailsAction: vi.fn(),
  updateMyBioAction: vi.fn(),
  updateMyNotificationPreferencesAction: vi.fn(),
  prepareAvatarUploadAction: vi.fn(),
  setMyAvatarAction: vi.fn(),
  deleteMyAccountAction: vi.fn(),
}))

const profile: MyProfile = {
  userId: "user-1",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  details: null,
}

describe("SettingsModal", () => {
  it("opens as the Settings dialog and goes back when Cancel is pressed", async () => {
    const user = userEvent.setup()
    render(
      <SettingsModal>
        <MyProfileForm profile={profile} variant="modal" />
      </SettingsModal>
    )

    const dialog = screen.getByRole("dialog", { name: "Settings" })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 3, name: "Personal information" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Cancel" }))

    expect(mockBack).toHaveBeenCalled()
  })
})
