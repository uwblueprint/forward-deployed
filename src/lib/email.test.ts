import { afterEach, describe, expect, it, vi } from "vitest"

import { isEmailConfigured, sendEmail } from "./email"

const message = { to: ["ann@example.com"], subject: "Reminder", text: "See you tomorrow." }

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("sendEmail", () => {
  it("says email isn't set up when there is no provider key", async () => {
    vi.stubEnv("EMAIL_PROVIDER_API_KEY", "")
    expect(await sendEmail(message)).toEqual({ ok: false, reason: "not_configured" })
  })

  it("still sends nothing with a key but no provider wired up", async () => {
    vi.stubEnv("EMAIL_PROVIDER_API_KEY", "key")
    expect(await sendEmail(message)).toEqual({ ok: false, reason: "not_configured" })
    expect(isEmailConfigured()).toBe(false)
  })
})
