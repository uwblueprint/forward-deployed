import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { mockStaff, rpc } = vi.hoisted(() => ({ mockStaff: vi.fn(), rpc: vi.fn() }))
const db = createQueryMock()

vi.mock("@/lib/staff-session", () => ({ requireStaffMembership: mockStaff }))

import { getRegistrationQuestions, insertEventQuestions, syncEventQuestions, toEventQuestion } from "./eventQuestions"

const ORG = "org-1"
const EVENT_ID = "40000000-0000-4000-8000-0000000000a1"
const Q1 = "50000000-0000-4000-8000-000000000001"
const Q2 = "50000000-0000-4000-8000-000000000002"
const ok = (data: unknown) => ({ data, error: null })
const supabase = { from: (table: string) => db.from(table), rpc } as never

function row(overrides: Record<string, unknown>) {
  return {
    id: Q1,
    organization_id: ORG,
    entity_type: "registration",
    event_id: null,
    field_name: "T-shirt size?",
    field_type: "select",
    required: true,
    options: ["S", "M"],
    description: null,
    position: 0,
    created_at: "x",
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockStaff.mockResolvedValue({ ok: true, data: { supabase, userId: "u1", organizationId: ORG } })
  rpc.mockResolvedValue({ data: null, error: null })
})

describe("toEventQuestion", () => {
  it("maps a custom field row, falling back to text for an unknown type", () => {
    expect(toEventQuestion(row({ description: "Unisex sizes" }) as never)).toEqual({
      id: Q1,
      eventId: null,
      fieldName: "T-shirt size?",
      fieldType: "select",
      required: true,
      options: ["S", "M"],
      description: "Unisex sizes",
      position: 0,
    })
    expect(toEventQuestion(row({ field_type: "radio", options: null }) as never)).toMatchObject({
      fieldType: "text",
      options: [],
    })
  })
})

describe("getRegistrationQuestions", () => {
  it("reads the organization's questions (no event) and the event's own", async () => {
    db.respond("custom_fields.select", ok([row({})]), ok([row({ id: Q2, event_id: EVENT_ID, field_type: "file", options: [] })]))
    const result = await getRegistrationQuestions(EVENT_ID)
    expect(result).toMatchObject({
      ok: true,
      data: { organization: [{ id: Q1, eventId: null }], event: [{ id: Q2, eventId: EVENT_ID, fieldType: "file" }] },
    })
    const [organizationQuery, eventQuery] = db.find("custom_fields.select")
    expect(argsOf(organizationQuery, "is")).toEqual(["event_id", null])
    expect(organizationQuery.chain).toContainEqual(["eq", ["organization_id", ORG]])
    expect(organizationQuery.chain).toContainEqual(["eq", ["entity_type", "registration"]])
    expect(eventQuery.chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
  })

  it("reads only the organization's questions for a new event", async () => {
    db.respond("custom_fields.select", ok([]))
    await expect(getRegistrationQuestions()).resolves.toEqual({ ok: true, data: { organization: [], event: [] } })
    expect(db.find("custom_fields.select")).toHaveLength(1)
  })

  it("treats a malformed event id as not found", async () => {
    await expect(getRegistrationQuestions("nope")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockStaff).not.toHaveBeenCalled()
  })

  it("passes on a caller who isn't staff", async () => {
    mockStaff.mockResolvedValue({ ok: false, error: { type: "forbidden" } })
    await expect(getRegistrationQuestions()).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
  })

  it("reports a read failure as a backend error", async () => {
    db.respond("custom_fields.select", { data: null, error: { code: "XX000", message: "boom" } })
    await expect(getRegistrationQuestions()).resolves.toMatchObject({ ok: false, error: { type: "backend" } })
  })
})

const question = (overrides: Record<string, unknown> = {}) => ({
  fieldName: "Dietary needs?",
  fieldType: "text" as const,
  required: false,
  description: null,
  options: [],
  ...overrides,
})

describe("insertEventQuestions", () => {
  it("adds one copy of each question to every event, in order, in one insert", async () => {
    db.respond("custom_fields.insert", ok(null))
    await insertEventQuestions(supabase, ORG, ["e1", "e2"], [question(), question({ fieldName: "Size?" })])
    const [insert] = db.find("custom_fields.insert")
    const rows = argsOf(insert, "insert")?.[0] as Array<Record<string, unknown>>
    expect(rows).toHaveLength(4)
    expect(rows[0]).toEqual({
      field_name: "Dietary needs?",
      field_type: "text",
      required: false,
      options: [],
      description: null,
      organization_id: ORG,
      entity_type: "registration",
      event_id: "e1",
      position: 0,
    })
    expect(rows[3]).toMatchObject({ field_name: "Size?", event_id: "e2", position: 1 })
  })

  it("does nothing without questions", async () => {
    await insertEventQuestions(supabase, ORG, ["e1"], [])
    expect(db.queries).toHaveLength(0)
  })

  it("throws a database error", async () => {
    db.respond("custom_fields.insert", { data: null, error: { code: "42501", message: "denied" } })
    await expect(insertEventQuestions(supabase, ORG, ["e1"], [question()])).rejects.toMatchObject({ code: "42501" })
  })
})

describe("syncEventQuestions", () => {
  it("removes, updates and adds questions, then saves their order", async () => {
    db.respond("custom_fields.select", ok([{ id: Q1 }, { id: Q2 }]))
    db.respond("custom_fields.delete", ok(null))
    db.respond("custom_fields.insert", ok({ id: "new-1" }))
    db.respond("custom_fields.update", ok(null))

    const result = await syncEventQuestions(supabase, ORG, EVENT_ID, [
      question({ fieldName: "Brand new" }),
      question({ id: Q2, fieldName: "Edited" }),
    ])

    expect(result).toBe("saved")
    const [remove] = db.find("custom_fields.delete")
    expect(remove.chain).toContainEqual(["in", ["id", [Q1]]])
    expect(remove.chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
    const [update] = db.find("custom_fields.update")
    expect(argsOf(update, "update")?.[0]).toMatchObject({ field_name: "Edited" })
    expect(update.chain).toContainEqual(["eq", ["id", Q2]])
    const [insert] = db.find("custom_fields.insert")
    expect(argsOf(insert, "insert")?.[0]).toMatchObject({ field_name: "Brand new", event_id: EVENT_ID })
    expect(rpc).toHaveBeenCalledWith("reorder_custom_fields", {
      target_entity_type: "registration",
      ordered_ids: ["new-1", Q2],
      target_event_id: EVENT_ID,
    })
  })

  it("treats an id that isn't this event's as a new question", async () => {
    db.respond("custom_fields.select", ok([]))
    db.respond("custom_fields.insert", ok({ id: "new-1" }))
    await syncEventQuestions(supabase, ORG, EVENT_ID, [question({ id: Q1 })])
    expect(db.find("custom_fields.update")).toHaveLength(0)
    expect(db.find("custom_fields.insert")).toHaveLength(1)
  })

  it("clears every question without reordering", async () => {
    db.respond("custom_fields.select", ok([{ id: Q1 }]))
    db.respond("custom_fields.delete", ok(null))
    await expect(syncEventQuestions(supabase, ORG, EVENT_ID, [])).resolves.toBe("saved")
    expect(rpc).not.toHaveBeenCalled()
  })

  it("reports questions changed underneath it as stale", async () => {
    db.respond("custom_fields.select", ok([{ id: Q1 }]))
    db.respond("custom_fields.update", ok(null))
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "ids don't match" } })
    await expect(syncEventQuestions(supabase, ORG, EVENT_ID, [question({ id: Q1 })])).resolves.toBe("stale")
  })

  it("throws other database errors", async () => {
    db.respond("custom_fields.select", { data: null, error: { code: "XX000", message: "boom" } })
    await expect(syncEventQuestions(supabase, ORG, EVENT_ID, [])).rejects.toMatchObject({ code: "XX000" })
  })
})
