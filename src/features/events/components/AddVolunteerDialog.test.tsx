import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AddVolunteerButton, matchesVolunteer } from "./AddVolunteerDialog"

const mockGetVolunteers = vi.fn()
const mockAdd = vi.fn()
const mockRefresh = vi.fn()
const mockToastSuccess = vi.fn()

vi.mock("../api/actions", () => ({
  getVolunteersToAddAction: (...args: unknown[]) => mockGetVolunteers(...args),
  addVolunteerToEventAction: (...args: unknown[]) => mockAdd(...args),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))
vi.mock("@/components/ui/toast", () => ({
  toast: { success: (...args: unknown[]) => mockToastSuccess(...args), error: vi.fn() },
}))

const volunteers = [
  { id: "v1", name: "Ann Lee", email: "ann@example.com" },
  { id: "v2", name: "Zoe Park", email: "zp@example.com" },
]
const question = {
  id: "q1",
  organization_id: "org-1",
  entity_type: "registration",
  field_name: "T-shirt size",
  field_type: "text",
  options: [],
  required: true,
  position: 0,
  description: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  render(<AddVolunteerButton eventId="e1" eventTitle="Pantry Sort" />)
  await user.click(screen.getByRole("button", { name: "Add Volunteer" }))
  return screen.findByRole("dialog", { name: "Add Volunteer" })
}

async function choose(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, search: string, name: string) {
  await user.type(await within(dialog).findByRole("combobox", { name: "Volunteer" }), search)
  await user.click(await screen.findByRole("option", { name: new RegExp(name) }))
}

beforeEach(() => {
  vi.clearAllMocks()
  mockGetVolunteers.mockResolvedValue({ ok: true, data: { volunteers, questions: [], roles: [] } })
  mockAdd.mockResolvedValue({ ok: true, data: { id: "r1" } })
})

describe("matchesVolunteer", () => {
  it("matches the name or the email, ignoring case", () => {
    expect(matchesVolunteer(volunteers[1], "PARK")).toBe(true)
    expect(matchesVolunteer(volunteers[1], "zp@")).toBe(true)
    expect(matchesVolunteer(volunteers[1], "ann")).toBe(false)
    expect(matchesVolunteer({ id: "v3", name: "No Email", email: null }, "example")).toBe(false)
    expect(matchesVolunteer(volunteers[0], "  ")).toBe(true)
  })
})

describe("AddVolunteerButton", () => {
  it("finds a volunteer by email and signs them up", async () => {
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    expect(mockGetVolunteers).toHaveBeenCalledWith("e1")

    await choose(user, dialog, "zp@", "Zoe Park")
    expect(screen.queryByRole("option", { name: /Ann Lee/ })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Add Volunteer" }))

    expect(mockAdd).toHaveBeenCalledWith("e1", "v2", {}, null)
    expect(mockToastSuccess).toHaveBeenCalledWith("Zoe Park is signed up for Pantry Sort.")
    expect(mockRefresh).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("asks for a volunteer before adding", async () => {
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    await user.click(await within(dialog).findByRole("button", { name: "Add Volunteer" }))
    expect(within(dialog).getByText("Choose a volunteer to add.")).toBeInTheDocument()
    expect(mockAdd).not.toHaveBeenCalled()
  })

  it("asks the organization's sign-up questions and checks required ones", async () => {
    mockGetVolunteers.mockResolvedValue({ ok: true, data: { volunteers, questions: [question], roles: [] } })
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    await choose(user, dialog, "ann", "Ann Lee")

    await user.click(within(dialog).getByRole("button", { name: "Add Volunteer" }))
    expect(within(dialog).getByText("Check the highlighted answers.")).toBeInTheDocument()
    expect(mockAdd).not.toHaveBeenCalled()

    await user.type(within(dialog).getByRole("textbox", { name: /T-shirt size/ }), "M")
    await user.click(within(dialog).getByRole("button", { name: "Add Volunteer" }))
    expect(mockAdd).toHaveBeenCalledWith("e1", "v1", { q1: "M" }, null)
  })

  it("explains a full event and refreshes the roster", async () => {
    mockAdd.mockResolvedValue({ ok: false, error: { type: "full" } })
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    await choose(user, dialog, "ann", "Ann Lee")
    await user.click(within(dialog).getByRole("button", { name: "Add Volunteer" }))

    expect(await within(dialog).findByText(/This event is full/)).toBeInTheDocument()
    expect(mockRefresh).toHaveBeenCalled()
    expect(mockToastSuccess).not.toHaveBeenCalled()
  })

  it("says when everyone is already signed up", async () => {
    mockGetVolunteers.mockResolvedValue({ ok: true, data: { volunteers: [], questions: [], roles: [] } })
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    expect(await within(dialog).findByText("Every approved volunteer is already signed up for this event.")).toBeInTheDocument()
    expect(within(dialog).queryByRole("button", { name: "Add Volunteer" })).not.toBeInTheDocument()
  })

  it("offers the event's roles, with full ones unavailable, and signs the volunteer up for one", async () => {
    const roles = [
      { id: "role-1", name: "Setup", spots: 2, filled: 2 },
      { id: "role-2", name: "Greeter", spots: 3, filled: 1 },
      { id: "role-3", name: "Runner", spots: null, filled: 4 },
    ]
    mockGetVolunteers.mockResolvedValue({ ok: true, data: { volunteers, questions: [], roles } })
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    await choose(user, dialog, "ann", "Ann Lee")

    const role = within(dialog).getByRole("combobox", { name: "Role" })
    expect(role).toHaveTextContent("No role")
    await user.click(role)
    expect(await screen.findByRole("option", { name: "Setup (full)" })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("option", { name: "Runner (4 signed up)" })).toBeInTheDocument()
    await user.click(screen.getByRole("option", { name: "Greeter (1/3 filled)" }))
    await user.click(within(dialog).getByRole("button", { name: "Add Volunteer" }))
    expect(mockAdd).toHaveBeenCalledWith("e1", "v1", {}, "role-2")
  })

  it("explains a full role and refreshes the roster", async () => {
    mockAdd.mockResolvedValue({ ok: false, error: { type: "role-full" } })
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    await choose(user, dialog, "ann", "Ann Lee")
    await user.click(within(dialog).getByRole("button", { name: "Add Volunteer" }))
    expect(await within(dialog).findByText(/role is full/)).toBeInTheDocument()
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("explains that staff can't add anyone when the event needs an uploaded file", async () => {
    const upload = { ...question, id: "q2", field_name: "Police check", field_type: "file" }
    mockGetVolunteers.mockResolvedValue({ ok: true, data: { volunteers, questions: [question, upload], roles: [] } })
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    expect(await within(dialog).findByText(/upload a file when they sign up \(“Police check”\)/)).toBeInTheDocument()
    expect(within(dialog).queryByRole("combobox", { name: "Volunteer" })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole("button", { name: "Add Volunteer" })).not.toBeInTheDocument()
    // The footer's Close, beside the dialog's own close button.
    expect(within(dialog).getAllByRole("button", { name: "Close" })).toHaveLength(2)
  })

  it("leaves out an optional file question, which only the volunteer can answer", async () => {
    const upload = { ...question, id: "q2", field_name: "Resume", field_type: "file", required: false }
    mockGetVolunteers.mockResolvedValue({ ok: true, data: { volunteers, questions: [upload], roles: [] } })
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    await choose(user, dialog, "ann", "Ann Lee")
    expect(within(dialog).queryByText("Resume")).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Add Volunteer" }))
    expect(mockAdd).toHaveBeenCalledWith("e1", "v1", {}, null)
  })

  it("says when the volunteers couldn't be loaded", async () => {
    mockGetVolunteers.mockResolvedValue({ ok: false, error: { type: "backend", message: "x" } })
    const user = userEvent.setup()
    const dialog = await openDialog(user)
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument()
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument()
    expect(within(dialog).queryByRole("button", { name: "Add Volunteer" })).not.toBeInTheDocument()
  })
})
