import { Activity } from "react"
import { render, screen, waitFor } from "@testing-library/react"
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

  it("opens again when its route is shown again after being closed (Next keeps hidden routes' state)", async () => {
    const user = userEvent.setup()
    const modal = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <SettingsModal>
          <MyProfileForm profile={profile} variant="modal" />
        </SettingsModal>
      </Activity>
    )
    const { rerender } = render(modal("visible"))

    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    // Back to the page underneath, then Settings opened from the sidebar again.
    rerender(modal("hidden"))
    rerender(modal("visible"))

    expect(await screen.findByRole("dialog", { name: "Settings" })).toBeInTheDocument()
  })

  it("opens again on the saved values, not the edits left by Cancel", async () => {
    const user = userEvent.setup()
    const modal = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <SettingsModal>
          <MyProfileForm profile={profile} variant="modal" />
        </SettingsModal>
      </Activity>
    )
    // In a browser the route is hidden before the closing animation ends, so the
    // dialog's contents stay mounted: an animation that never ends does the same here.
    // (jsdom has no getAnimations, so it is added for this test and taken away after.)
    Object.defineProperty(Element.prototype, "getAnimations", {
      configurable: true,
      value: () => [{ finished: new Promise(() => {}) }],
    })
    try {
      const { rerender } = render(modal("visible"))

      await user.clear(screen.getByRole("textbox", { name: "First name" }))
      await user.type(screen.getByRole("textbox", { name: "First name" }), "Unsaved")
      await user.click(screen.getByRole("button", { name: "Cancel" }))
      rerender(modal("hidden"))
      rerender(modal("visible"))

      await screen.findByRole("dialog", { name: "Settings" })
      expect(screen.getByRole("textbox", { name: "First name" })).toHaveValue("Ada")
    } finally {
      delete (Element.prototype as Partial<Element>).getAnimations
    }
  })
})
