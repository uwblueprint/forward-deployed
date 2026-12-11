import { describe, expect, it } from "vitest"

import { signedLinkResponse, unavailableResponse } from "./file-route"

describe("file route responses", () => {
  it("redirects to the signed link", () => {
    const response = signedLinkResponse({ ok: true, data: "https://storage.example/file?token=1" }, "Gone.")
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("https://storage.example/file?token=1")
  })

  it("answers every refusal with the same 404 and its message", async () => {
    for (const type of ["unauthenticated", "forbidden", "not-found"]) {
      const response = signedLinkResponse({ ok: false, error: { type } }, "This file isn't available.")
      expect(response.status).toBe(404)
      expect(await response.text()).toBe("This file isn't available.")
    }
  })

  it("answers a backend failure with a 500 and the generic message", async () => {
    const response = unavailableResponse({ type: "backend" }, "This file isn't available.")
    expect(response.status).toBe(500)
    expect(await response.text()).toBe("Something went wrong. Please try again.")
  })
})
