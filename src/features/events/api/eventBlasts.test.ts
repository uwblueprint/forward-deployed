import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const mockGetUser = vi.fn()
const mockGetUserRole = vi.fn()
const mockRpc = vi.fn()
const mockSendEmail = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => db.from(table),
    rpc: (...args: unknown[]) => mockRpc(...args),
  })),
}))
vi.mock("@/lib/user-role", () => ({ getUserRole: (...args: unknown[]) => mockGetUserRole(...args) }))
vi.mock("@/lib/email", () => ({ sendEmail: (...args: unknown[]) => mockSendEmail(...args) }))

import { getEventBlasts, sendEventBlast } from "./eventBlasts"

const EVENT_ID = "40000000-0000-4000-8000-0000000000a1"
const BLAST_ID = "a0000000-0000-4000-8000-000000000001"
const ok = (data: unknown) => ({ data, error: null })
const input = { subject: "  Reminder  ", body: "See you at 9.", audience: "registered" }

function signUp(status: string, email: string | null, attendance_status: string | null = null) {
  return { status, attendance_status, volunteer: { user: { email } } }
}

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockGetUserRole.mockResolvedValue("manager")
  mockSendEmail.mockResolvedValue({ ok: false, reason: "not_configured" })
  mockRpc.mockResolvedValue({ data: {}, error: null })
})

describe("getEventBlasts", () => {
  it("lists the event's blasts newest first, with who sent each", async () => {
    const blast = { id: BLAST_ID, subject: "Hi", sender: { first_name: "Sam", last_name: "Lee" } }
    db.respond("event_blasts.select", ok([blast]))
    expect(await getEventBlasts(EVENT_ID)).toEqual({ ok: true, data: [blast] })
    const [read] = db.find("event_blasts.select")
    expect(read.chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
    expect(read.chain).toContainEqual(["order", ["created_at", { ascending: false }]])
    expect(String(argsOf(read, "select")?.[0])).toContain("sender:users!event_blasts_sent_by_fkey(first_name, last_name)")
  })

  it("is staff-only and hides database errors", async () => {
    mockGetUserRole.mockResolvedValue("volunteer")
    expect(await getEventBlasts(EVENT_ID)).toEqual({ ok: false, error: { type: "forbidden" } })
    mockGetUserRole.mockResolvedValue("admin")
    db.respond("event_blasts.select", { data: null, error: { code: "XX000", message: "boom" } })
    expect(await getEventBlasts(EVENT_ID)).toMatchObject({ ok: false, error: { type: "backend" } })
  })
})

describe("sendEventBlast", () => {
  function roster() {
    db.respond("events.select", ok({ id: EVENT_ID }))
    db.respond(
      "registrations.select",
      ok([signUp("registered", "ann@example.com"), signUp("registered", "bo@example.com", "attended"), signUp("pending", "cy@example.com")])
    )
  }

  it("saves the blast and records honestly that email isn't set up", async () => {
    roster()
    db.respond("event_blasts.insert", ok({ id: BLAST_ID }))

    expect(await sendEventBlast(EVENT_ID, input)).toEqual({
      ok: true,
      data: { id: BLAST_ID, deliveryStatus: "not_configured", recipients: 2 },
    })
    expect(argsOf(db.find("event_blasts.insert")[0], "insert")).toEqual([
      { event_id: EVENT_ID, subject: "Reminder", body: "See you at 9.", audience: "registered" },
    ])
    expect(mockSendEmail).toHaveBeenCalledWith({
      to: ["ann@example.com", "bo@example.com"],
      subject: "Reminder",
      text: "See you at 9.",
    })
    expect(mockRpc).toHaveBeenCalledWith("record_blast_delivery", {
      target_blast_id: BLAST_ID,
      outcome: "not_configured",
      recipients: 2,
    })
  })

  it("records a sent blast with how many it went to, and a failure with our own message", async () => {
    roster()
    db.respond("event_blasts.insert", ok({ id: BLAST_ID }))
    mockSendEmail.mockResolvedValueOnce({ ok: true, sent: 1 })
    const sent = await sendEventBlast(EVENT_ID, { ...input, audience: "attended" })
    expect(sent).toEqual({ ok: true, data: { id: BLAST_ID, deliveryStatus: "sent", recipients: 1 } })
    expect(mockRpc).toHaveBeenLastCalledWith("record_blast_delivery", { target_blast_id: BLAST_ID, outcome: "sent", recipients: 1 })

    roster()
    db.respond("event_blasts.insert", ok({ id: BLAST_ID }))
    mockSendEmail.mockResolvedValueOnce({ ok: false, reason: "failed", message: "The provider refused it." })
    await sendEventBlast(EVENT_ID, { ...input, audience: "everyone" })
    expect(mockRpc).toHaveBeenLastCalledWith("record_blast_delivery", {
      target_blast_id: BLAST_ID,
      outcome: "failed",
      recipients: 3,
      error_message: "The provider refused it.",
    })
  })

  it("refuses an audience with nobody to send to, without saving anything", async () => {
    db.respond("events.select", ok({ id: EVENT_ID }))
    db.respond("registrations.select", ok([signUp("registered", "ann@example.com")]))
    expect(await sendEventBlast(EVENT_ID, { ...input, audience: "pending" })).toEqual({
      ok: false,
      error: { type: "no-recipients" },
    })
    expect(db.find("event_blasts.insert")).toHaveLength(0)
  })

  it.each([
    [{ ...input, subject: "   " }, "subject"],
    [{ ...input, subject: "x".repeat(201) }, "subject"],
    [{ ...input, body: "" }, "body"],
    [{ ...input, body: "x".repeat(10_001) }, "body"],
    [{ ...input, audience: "cancelled" }, "audience"],
  ])("validates the blast before anything else (%#)", async (bad, field) => {
    const result = await sendEventBlast(EVENT_ID, bad)
    expect(result).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(!result.ok && result.error.type === "validation" && result.error.fieldErrors[field]).toBeTruthy()
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("treats a missing event as not found and maps a refused insert", async () => {
    expect(await sendEventBlast("nope", input)).toEqual({ ok: false, error: { type: "not-found" } })
    db.respond("events.select", ok(null))
    expect(await sendEventBlast(EVENT_ID, input)).toEqual({ ok: false, error: { type: "not-found" } })

    roster()
    db.respond("event_blasts.insert", { data: null, error: { code: "42501", message: "denied" } })
    expect(await sendEventBlast(EVENT_ID, input)).toEqual({ ok: false, error: { type: "forbidden" } })
    expect(mockSendEmail).not.toHaveBeenCalled()
  })

  it("reports a failure to record the outcome", async () => {
    roster()
    db.respond("event_blasts.insert", ok({ id: BLAST_ID }))
    mockRpc.mockResolvedValue({ data: null, error: { code: "55000", message: "already recorded" } })
    expect(await sendEventBlast(EVENT_ID, input)).toMatchObject({ ok: false, error: { type: "backend" } })
  })
})
