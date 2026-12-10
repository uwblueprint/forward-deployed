import { beforeEach, describe, expect, it, vi } from "vitest"

const mockDocumentUrl = vi.fn()
const mockWaiverUrl = vi.fn()
const mockRegistrationFileUrl = vi.fn()

vi.mock("@/features/events", () => ({
  getEventDocumentUrl: (...args: unknown[]) => mockDocumentUrl(...args),
  getEventWaiverUrl: (...args: unknown[]) => mockWaiverUrl(...args),
  getRegistrationFileUrl: (...args: unknown[]) => mockRegistrationFileUrl(...args),
}))

import { GET as getDocument } from "./documents/[documentId]/route"
import { GET as getRegistrationFile } from "./registrations/[registrationId]/files/[questionId]/route"
import { GET as getWaiver } from "./waiver/route"

const request = new Request("http://localhost/admin/events/e1")
const signed = { ok: true, data: "https://files.example/signed?token=abc" }

beforeEach(() => vi.clearAllMocks())

describe("staff event file routes", () => {
  it("redirect to a fresh signed link for what the ids name", async () => {
    mockDocumentUrl.mockResolvedValue(signed)
    mockWaiverUrl.mockResolvedValue(signed)
    mockRegistrationFileUrl.mockResolvedValue(signed)

    const responses = [
      await getDocument(request, { params: Promise.resolve({ id: "e1", documentId: "d1" }) }),
      await getWaiver(request, { params: Promise.resolve({ id: "e1" }) }),
      await getRegistrationFile(request, { params: Promise.resolve({ id: "e1", registrationId: "r1", questionId: "q1" }) }),
    ]
    for (const response of responses) {
      expect(response.status).toBe(307)
      expect(response.headers.get("location")).toBe(signed.data)
    }
    expect(mockDocumentUrl).toHaveBeenCalledWith("e1", "d1")
    expect(mockWaiverUrl).toHaveBeenCalledWith("e1")
    expect(mockRegistrationFileUrl).toHaveBeenCalledWith("e1", "r1", "q1")
  })

  it.each(["unauthenticated", "forbidden", "not-found"])("answer %s with the same 404", async (type) => {
    mockDocumentUrl.mockResolvedValue({ ok: false, error: { type } })
    const response = await getDocument(request, { params: Promise.resolve({ id: "e1", documentId: "d1" }) })
    expect(response.status).toBe(404)
    expect(response.headers.get("location")).toBeNull()
  })

  it("answer a database failure with a 500 that hides it", async () => {
    mockRegistrationFileUrl.mockResolvedValue({ ok: false, error: { type: "backend", message: "boom" } })
    const response = await getRegistrationFile(request, {
      params: Promise.resolve({ id: "e1", registrationId: "r1", questionId: "q1" }),
    })
    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain("boom")
  })
})
