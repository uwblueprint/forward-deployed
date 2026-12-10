import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const mockGetUser = vi.fn()
const mockRpc = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table), rpc: mockRpc })),
}))

import { createCustomField, deleteCustomField, reorderCustomFields, updateCustomField } from "./customFields"

const ORG = "a1b2c3d4-0000-4000-8000-000000000001"
const Q1 = "a1b2c3d4-0000-4000-8000-0000000000a1"
const Q2 = "a1b2c3d4-0000-4000-8000-0000000000a2"
const Q3 = "a1b2c3d4-0000-4000-8000-0000000000a3"
const EVENT = "a1b2c3d4-0000-4000-8000-0000000000e1"

function signedInAs(role: string | null) {
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  db.respond("memberships.select", { data: role ? { organization_id: ORG, role } : null, error: null })
}

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: Q1,
    organization_id: ORG,
    entity_type: "application",
    field_name: "T-shirt size",
    field_type: "select",
    required: true,
    options: ["S", "M"],
    description: null,
    event_id: null,
    position: 3,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...overrides,
  }
}

const shirtQuestion = {
  entityType: "application",
  fieldName: " T-shirt size ",
  fieldType: "select",
  required: true,
  options: ["S", " M "],
}

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
})

describe("createCustomField", () => {
  it("adds the question after the last one of its kind", async () => {
    signedInAs("admin")
    db.respond("custom_fields.select", { data: { position: 2 }, error: null })
    db.respond("custom_fields.insert", { data: row(), error: null })

    const result = await createCustomField(shirtQuestion)

    expect(result).toEqual({
      ok: true,
      data: {
        id: Q1,
        fieldName: "T-shirt size",
        fieldType: "select",
        required: true,
        options: ["S", "M"],
        description: null,
        position: 3,
      },
    })
    expect(argsOf(db.find("custom_fields.insert")[0], "insert")).toEqual([
      {
        organization_id: ORG,
        entity_type: "application",
        field_name: "T-shirt size",
        field_type: "select",
        required: true,
        options: ["S", "M"],
        description: null,
        position: 3,
      },
    ])
    const last = db.find("custom_fields.select")[0]
    expect(last.chain).toContainEqual(["eq", ["entity_type", "application"]])
    // The organization's own list: no event's questions count.
    expect(last.chain).toContainEqual(["is", ["event_id", null]])
  })

  it("saves the question's helper text", async () => {
    signedInAs("admin")
    db.respond("custom_fields.select", { data: null, error: null })
    db.respond("custom_fields.insert", { data: row({ description: "This will not affect your application." }), error: null })

    const result = await createCustomField({ ...shirtQuestion, description: " This will not affect your application. " })

    expect(argsOf(db.find("custom_fields.insert")[0], "insert")).toEqual([
      expect.objectContaining({ description: "This will not affect your application." }),
    ])
    expect(result).toMatchObject({ ok: true, data: { description: "This will not affect your application." } })
  })

  it("lets a manager add a question to one of the organization's events, at the end of that event's list", async () => {
    signedInAs("manager")
    db.respond("events.select", { data: { id: EVENT }, error: null })
    db.respond("custom_fields.select", { data: { position: 0 }, error: null })
    db.respond("custom_fields.insert", { data: row({ entity_type: "registration", event_id: EVENT, position: 1 }), error: null })

    const result = await createCustomField({ ...shirtQuestion, entityType: "registration", eventId: EVENT })

    expect(result).toMatchObject({ ok: true })
    expect(db.find("events.select")[0].chain).toContainEqual(["eq", ["organization_id", ORG]])
    expect(db.find("custom_fields.select")[0].chain).toContainEqual(["eq", ["event_id", EVENT]])
    expect(argsOf(db.find("custom_fields.insert")[0], "insert")).toEqual([
      expect.objectContaining({ entity_type: "registration", event_id: EVENT, position: 1 }),
    ])
  })

  it("can ask an event's registration for a file", async () => {
    signedInAs("admin")
    db.respond("events.select", { data: { id: EVENT }, error: null })
    db.respond("custom_fields.select", { data: null, error: null })
    db.respond("custom_fields.insert", { data: row({ entity_type: "registration", field_type: "file", options: [] }), error: null })

    await createCustomField({ ...shirtQuestion, entityType: "registration", fieldType: "file", eventId: EVENT })

    expect(argsOf(db.find("custom_fields.insert")[0], "insert")).toEqual([
      expect.objectContaining({ field_type: "file", options: [], event_id: EVENT }),
    ])
  })

  it("won't add a question to another organization's event", async () => {
    signedInAs("manager")
    db.respond("events.select", { data: null, error: null })

    await expect(createCustomField({ ...shirtQuestion, entityType: "registration", eventId: EVENT })).resolves.toEqual({
      ok: false,
      error: { type: "not-found" },
    })
    expect(db.find("custom_fields.insert")).toHaveLength(0)
  })

  it("starts at position 0 when it's the first question", async () => {
    signedInAs("admin")
    db.respond("custom_fields.select", { data: null, error: null })
    db.respond("custom_fields.insert", { data: row({ position: 0 }), error: null })

    await createCustomField({ ...shirtQuestion, entityType: "registration" })

    expect(argsOf(db.find("custom_fields.insert")[0], "insert")).toEqual([
      expect.objectContaining({ entity_type: "registration", position: 0 }),
    ])
  })

  it("drops options from a question type that has none", async () => {
    signedInAs("admin")
    db.respond("custom_fields.select", { data: null, error: null })
    db.respond("custom_fields.insert", { data: row({ field_type: "text", options: [] }), error: null })

    await createCustomField({ ...shirtQuestion, fieldType: "text" })

    expect(argsOf(db.find("custom_fields.insert")[0], "insert")).toEqual([
      expect.objectContaining({ field_type: "text", options: [] }),
    ])
  })

  it("requires options for a select question", async () => {
    const result = await createCustomField({ ...shirtQuestion, options: [] })

    expect(result).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { options: ["Add at least one option"] } } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("refuses a manager", async () => {
    signedInAs("manager")

    await expect(createCustomField(shirtQuestion)).resolves.toEqual({ ok: false, error: { type: "not-allowed" } })
    expect(db.find("custom_fields.insert")).toHaveLength(0)
  })

  it("maps a failed options check to the options field", async () => {
    signedInAs("admin")
    db.respond("custom_fields.select", { data: null, error: null })
    db.respond("custom_fields.insert", {
      data: null,
      error: { code: "23514", message: 'new row for relation "custom_fields" violates check constraint "custom_fields_options_check"' },
    })

    await expect(createCustomField(shirtQuestion)).resolves.toEqual({
      ok: false,
      error: {
        type: "validation",
        fieldErrors: { options: ["Select questions need at least one option; other types have none"] },
      },
    })
  })

  it("maps an RLS refusal to not-allowed", async () => {
    signedInAs("admin")
    db.respond("custom_fields.select", { data: null, error: null })
    db.respond("custom_fields.insert", { data: null, error: { code: "42501", message: "new row violates row-level security policy" } })

    await expect(createCustomField(shirtQuestion)).resolves.toEqual({ ok: false, error: { type: "not-allowed" } })
  })
})

describe("updateCustomField", () => {
  const edit = { fieldName: "Shirt size", fieldType: "multiselect", required: false, options: ["S", "M", "L"] }

  it("changes the question in the caller's organization", async () => {
    signedInAs("admin")
    db.respond("custom_fields.update", {
      data: row({ field_name: "Shirt size", field_type: "multiselect", required: false, options: ["S", "M", "L"] }),
      error: null,
    })

    const result = await updateCustomField(Q1, edit)

    expect(result).toMatchObject({ ok: true, data: { fieldName: "Shirt size", fieldType: "multiselect", options: ["S", "M", "L"] } })
    const update = db.find("custom_fields.update")[0]
    expect(argsOf(update, "update")).toEqual([
      { field_name: "Shirt size", field_type: "multiselect", required: false, options: ["S", "M", "L"], description: null },
    ])
    expect(update.chain).toContainEqual(["eq", ["id", Q1]])
    expect(update.chain).toContainEqual(["eq", ["organization_id", ORG]])
  })

  it("returns not-found for a question that isn't there", async () => {
    signedInAs("admin")
    db.respond("custom_fields.update", { data: null, error: null })

    await expect(updateCustomField(Q1, edit)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("returns not-found for a malformed id without asking the database", async () => {
    await expect(updateCustomField("nope", edit)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("refuses duplicate options", async () => {
    const result = await updateCustomField(Q1, { ...edit, options: ["S", "s"] })

    expect(result).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { options: expect.any(Array) } } })
  })
})

describe("deleteCustomField", () => {
  it("removes the question", async () => {
    signedInAs("admin")
    db.respond("custom_fields.delete", { data: { id: Q1 }, error: null })

    await expect(deleteCustomField(Q1)).resolves.toEqual({ ok: true, data: { id: Q1 } })
    expect(db.find("custom_fields.delete")[0].chain).toContainEqual(["eq", ["organization_id", ORG]])
  })

  it("returns not-found when nothing was removed", async () => {
    signedInAs("admin")
    db.respond("custom_fields.delete", { data: null, error: null })

    await expect(deleteCustomField(Q1)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("refuses a manager the organization's own questions", async () => {
    signedInAs("manager")
    db.respond("custom_fields.select", { data: { event_id: null }, error: null })

    await expect(deleteCustomField(Q1)).resolves.toEqual({ ok: false, error: { type: "not-allowed" } })
    expect(db.find("custom_fields.delete")).toHaveLength(0)
  })

  it("lets a manager remove an event's question", async () => {
    signedInAs("manager")
    db.respond("custom_fields.select", { data: { event_id: EVENT }, error: null })
    db.respond("custom_fields.delete", { data: { id: Q1 }, error: null })

    await expect(deleteCustomField(Q1)).resolves.toEqual({ ok: true, data: { id: Q1 } })
  })
})

describe("reorderCustomFields", () => {
  it("reorders in one database call", async () => {
    signedInAs("admin")
    mockRpc.mockResolvedValue({ data: null, error: null })

    const result = await reorderCustomFields({ entityType: "application", ids: [Q2, Q1, Q3] })

    expect(result).toEqual({ ok: true, data: { ids: [Q2, Q1, Q3] } })
    expect(mockRpc).toHaveBeenCalledWith("reorder_custom_fields", {
      target_entity_type: "application",
      ordered_ids: [Q2, Q1, Q3],
    })
    expect(db.find("custom_fields.update")).toHaveLength(0)
  })

  it("reorders one event's questions, for any staff", async () => {
    signedInAs("manager")
    mockRpc.mockResolvedValue({ data: null, error: null })

    await reorderCustomFields({ entityType: "registration", eventId: EVENT, ids: [Q2, Q1] })

    expect(mockRpc).toHaveBeenCalledWith("reorder_custom_fields", {
      target_entity_type: "registration",
      ordered_ids: [Q2, Q1],
      target_event_id: EVENT,
    })
  })

  it("changes nothing if the questions changed since the page loaded", async () => {
    signedInAs("admin")
    mockRpc.mockResolvedValue({ data: null, error: { code: "22023", message: "The questions changed; reload and try again" } })

    const result = await reorderCustomFields({ entityType: "application", ids: [Q2, Q1] })

    expect(result).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { ids: expect.any(Array) } } })
  })

  it("reports a failed reorder", async () => {
    signedInAs("admin")
    mockRpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } })

    await expect(reorderCustomFields({ entityType: "application", ids: [Q2, Q1] })).resolves.toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })

  it("rejects a repeated id", async () => {
    const result = await reorderCustomFields({ entityType: "application", ids: [Q1, Q1] })

    expect(result).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })
})
