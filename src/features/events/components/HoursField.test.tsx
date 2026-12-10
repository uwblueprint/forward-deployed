import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { HoursField } from "./HoursField"

const mockSetHours = vi.fn()
const mockRefresh = vi.fn()

vi.mock("../api/actions", () => ({ setAttendanceHoursAction: (...args: unknown[]) => mockSetHours(...args) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))

function renderField(hours: number | null = 1.5) {
  const onError = vi.fn()
  render(<HoursField registrationId="r1" volunteerName="Ellis Chen" hours={hours} eventHours={2} onError={onError} />)
  return { onError, field: screen.getByRole("spinbutton", { name: "Hours for Ellis Chen" }) }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSetHours.mockResolvedValue({ ok: true, data: null })
})

describe("HoursField", () => {
  it("allows 0 to 24 in quarter hours and shows the event's length when blank", () => {
    const { field } = renderField(null)
    expect(field).toHaveAttribute("min", "0")
    expect(field).toHaveAttribute("max", "24")
    expect(field).toHaveAttribute("step", "0.25")
    expect(field).toHaveAttribute("placeholder", "2")
    expect(field).toHaveValue(null)
  })

  it("goes back to the event's length when cleared", async () => {
    const user = userEvent.setup()
    const { field } = renderField()
    await user.clear(field)
    await user.tab()
    expect(mockSetHours).toHaveBeenCalledWith("r1", null)
  })

  it("doesn't save an unchanged value, and Escape puts back what was saved", async () => {
    const user = userEvent.setup()
    const { field } = renderField()
    await user.click(field)
    await user.tab()
    expect(mockSetHours).not.toHaveBeenCalled()

    await user.clear(field)
    await user.type(field, "3{Escape}")
    expect(field).toHaveValue(1.5)
    await user.tab()
    expect(mockSetHours).not.toHaveBeenCalled()
  })

  it("refuses a value that isn't a quarter hour", async () => {
    const user = userEvent.setup()
    const { field, onError } = renderField()
    await user.clear(field)
    await user.type(field, "1.1")
    await user.tab()
    expect(onError).toHaveBeenCalledWith(expect.stringMatching(/^Ellis Chen: Enter hours from 0 to 24 in quarter hours/))
    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(mockSetHours).not.toHaveBeenCalled()
  })

  it("puts the saved value back and explains when the server refuses", async () => {
    mockSetHours.mockResolvedValue({ ok: false, error: { type: "hours-not-allowed" } })
    const user = userEvent.setup()
    const { field, onError } = renderField()
    await user.clear(field)
    await user.type(field, "4{Enter}")
    expect(mockSetHours).toHaveBeenCalledWith("r1", 4)
    expect(onError).toHaveBeenLastCalledWith(expect.any(String))
    expect(onError.mock.lastCall?.[0]).not.toBeNull()
    expect(field).toHaveValue(1.5)
    expect(mockRefresh).toHaveBeenCalled()
  })
})
