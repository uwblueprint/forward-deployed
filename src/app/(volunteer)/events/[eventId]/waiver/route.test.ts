import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockWaiverUrl, mockDocumentUrl } = vi.hoisted(() => ({ mockWaiverUrl: vi.fn(), mockDocumentUrl: vi.fn() }))

vi.mock("@/features/events", () => ({
  getVolunteerWaiverUrl: (...args: unknown[]) => mockWaiverUrl(...args),
  getVolunteerEventDocumentUrl: (...args: unknown[]) => mockDocumentUrl(...args),
}))

import { GET as getDocument } from "../documents/[documentId]/route"
import { GET as getWaiver } from "./route"

const request = new Request("http://localhost/events/e1/waiver")

beforeEach(() => vi.clearAllMocks())

describe("volunteer file links", () => {
  it("redirects to a fresh signed link for the waiver", async () => {
    mockWaiverUrl.mockResolvedValue({ ok: true, data: "https://storage.example/waiver?token=1" })

    const response = await getWaiver(request, { params: Promise.resolve({ eventId: "e1" }) })

    expect(mockWaiverUrl).toHaveBeenCalledWith("e1")
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("https://storage.example/waiver?token=1")
  })

  it("answers 404 alike for anything the caller can't have, and 500 for a failure", async () => {
    mockWaiverUrl.mockResolvedValue({ ok: false, error: { type: "unauthenticated" } })
    expect((await getWaiver(request, { params: Promise.resolve({ eventId: "e1" }) })).status).toBe(404)

    mockWaiverUrl.mockResolvedValue({ ok: false, error: { type: "backend", message: "x" } })
    expect((await getWaiver(request, { params: Promise.resolve({ eventId: "e1" }) })).status).toBe(500)
  })

  it("redirects to a document the caller may read", async () => {
    mockDocumentUrl.mockResolvedValue({ ok: true, data: "https://storage.example/doc" })

    const response = await getDocument(request, { params: Promise.resolve({ eventId: "e1", documentId: "d1" }) })

    expect(mockDocumentUrl).toHaveBeenCalledWith("e1", "d1")
    expect(response.headers.get("location")).toBe("https://storage.example/doc")

    mockDocumentUrl.mockResolvedValue({ ok: false, error: { type: "not-found" } })
    expect((await getDocument(request, { params: Promise.resolve({ eventId: "e1", documentId: "d1" }) })).status).toBe(404)
  })
})
