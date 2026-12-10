import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { actions, refresh, uploadToSignedUrl, storageFrom, toastSuccess } = vi.hoisted(() => ({
  actions: {
    prepareOrganizationFileUploadAction: vi.fn(),
    saveOrganizationFileAction: vi.fn(),
    removeOrganizationFileAction: vi.fn(),
  },
  refresh: vi.fn(),
  uploadToSignedUrl: vi.fn(),
  storageFrom: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock("../api/actions", () => actions)
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("@/components/ui/toast", () => ({ toast: { success: toastSuccess } }))
vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => ({ storage: { from: storageFrom } }),
}))

import { OrganizationFileField } from "./OrganizationFileField"

const SLOT = { path: "org-1/11111111-1111-4111-8111-111111111111.jpg", token: "t" }

function image(size = 1024, type = "image/jpeg") {
  return new File([new Uint8Array(size)], "team.jpg", { type })
}

beforeEach(() => {
  vi.clearAllMocks()
  storageFrom.mockReturnValue({ uploadToSignedUrl })
  uploadToSignedUrl.mockResolvedValue({ data: { path: SLOT.path }, error: null })
  actions.prepareOrganizationFileUploadAction.mockResolvedValue({ ok: true, data: SLOT })
  actions.saveOrganizationFileAction.mockResolvedValue({ ok: true, data: { kind: "onboarding-image", path: SLOT.path, url: "x" } })
  actions.removeOrganizationFileAction.mockResolvedValue({ ok: true, data: { kind: "waiver" } })
})

describe("OrganizationFileField", () => {
  it("uploads the onboarding image to the slot the server named, then saves it", async () => {
    const user = userEvent.setup()
    render(<OrganizationFileField kind="onboarding-image" label="Onboarding image" description="Shown in black and white." />)

    expect(screen.getByRole("group", { name: "Onboarding image" })).toHaveAccessibleDescription("Shown in black and white.")
    const file = image()
    await user.upload(screen.getByLabelText("Onboarding image file"), file)

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Onboarding image saved"))
    expect(actions.prepareOrganizationFileUploadAction).toHaveBeenCalledWith({
      kind: "onboarding-image",
      contentType: "image/jpeg",
      size: 1024,
    })
    expect(storageFrom).toHaveBeenCalledWith("org-assets")
    expect(uploadToSignedUrl).toHaveBeenCalledWith(SLOT.path, SLOT.token, file, { contentType: "image/jpeg" })
    expect(actions.saveOrganizationFileAction).toHaveBeenCalledWith("onboarding-image", SLOT.path)
    expect(refresh).toHaveBeenCalled()
  })

  it("shows the current image in black and white, with Replace and Remove", () => {
    render(
      <OrganizationFileField
        kind="onboarding-image"
        label="Onboarding image"
        description="Shown in black and white."
        imageUrl="https://example.org/team.jpg"
      />
    )

    expect(screen.getByRole("img", { name: "The current onboarding image" })).toHaveClass("grayscale")
    expect(screen.getByRole("button", { name: "Replace image" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Remove image" })).toBeInTheDocument()
  })

  it("refuses a file that's too big or the wrong type before uploading anything", async () => {
    const user = userEvent.setup({ applyAccept: false })
    render(<OrganizationFileField kind="onboarding-image" label="Onboarding image" description="Photo." />)

    await user.upload(screen.getByLabelText("Onboarding image file"), image(5 * 1024 * 1024 + 1))
    expect(screen.getByRole("alert")).toHaveTextContent("Choose an image of 5 MB or less")

    await user.upload(screen.getByLabelText("Onboarding image file"), image(10, "image/gif"))
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a JPG, PNG or WebP image")
    expect(actions.prepareOrganizationFileUploadAction).not.toHaveBeenCalled()
  })

  it("says why the server refused the file", async () => {
    const user = userEvent.setup()
    actions.saveOrganizationFileAction.mockResolvedValue({
      ok: false,
      error: { type: "validation", fieldErrors: { file: ["The upload didn't finish. Try again."] } },
    })
    render(<OrganizationFileField kind="onboarding-image" label="Onboarding image" description="Photo." />)

    await user.upload(screen.getByLabelText("Onboarding image file"), image())

    expect(await screen.findByRole("alert")).toHaveTextContent("The upload didn't finish. Try again.")
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it("links the current waiver and removes it", async () => {
    const user = userEvent.setup()
    render(
      <OrganizationFileField kind="waiver" label="Waiver" description="Applicants sign it." fileHref="/admin/settings/waiver" />
    )

    expect(screen.getByRole("link", { name: "Waiver, PDF (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/settings/waiver"
    )
    await user.click(screen.getByRole("button", { name: "Remove waiver" }))

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Waiver removed"))
    expect(actions.removeOrganizationFileAction).toHaveBeenCalledWith("waiver")
  })
})
