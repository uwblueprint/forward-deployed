import { afterEach, describe, expect, it, vi } from "vitest"

import { BACKEND_ERROR_MESSAGE, backendError } from "./server-errors"

afterEach(() => vi.restoreAllMocks())

describe("backendError", () => {
  it("returns only the generic message, never the real one", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const real = { message: 'new row violates check constraint "volunteers_text_length"', code: "23514", details: "secret" }

    const result = backendError("volunteers/volunteerProfile", real)

    expect(result).toEqual({ type: "backend", message: BACKEND_ERROR_MESSAGE })
    expect(JSON.stringify(result)).not.toContain("volunteers_text_length")
    expect(JSON.stringify(result)).not.toContain("23514")
  })

  it("logs the real error on the server, with where it happened", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const real = new Error("connection refused")

    backendError("crm/applicationReview", real)

    expect(log).toHaveBeenCalledWith("[crm/applicationReview]", real)
  })
})
