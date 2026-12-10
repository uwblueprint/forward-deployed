import { beforeEach, describe, expect, it } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

import { insertEventRoles, syncEventRoles } from "./eventRoles"

const EVENT_ID = "e1"
const R1 = "60000000-0000-4000-8000-000000000001"
const R2 = "60000000-0000-4000-8000-000000000002"
const db = createQueryMock()
const supabase = { from: (table: string) => db.from(table) } as never
const ok = (data: unknown) => ({ data, error: null })

beforeEach(() => db.reset())

describe("insertEventRoles", () => {
  it("adds the roles to every event in one insert, in order", async () => {
    db.respond("event_roles.insert", ok(null))
    await insertEventRoles(supabase, ["e1", "e2"], [
      { name: "Driver", spots: 2 },
      { name: "Greeter", spots: null },
    ])
    const rows = argsOf(db.find("event_roles.insert")[0], "insert")?.[0]
    expect(rows).toEqual([
      { event_id: "e1", name: "Driver", spots: 2, position: 0 },
      { event_id: "e1", name: "Greeter", spots: null, position: 1 },
      { event_id: "e2", name: "Driver", spots: 2, position: 0 },
      { event_id: "e2", name: "Greeter", spots: null, position: 1 },
    ])
  })

  it("does nothing without roles and throws a database error", async () => {
    await insertEventRoles(supabase, ["e1"], [])
    expect(db.queries).toHaveLength(0)
    db.respond("event_roles.insert", { data: null, error: { code: "23505", message: "duplicate" } })
    await expect(insertEventRoles(supabase, ["e1"], [{ name: "Driver", spots: null }])).rejects.toMatchObject({
      code: "23505",
    })
  })
})

describe("syncEventRoles", () => {
  it("removes left-out roles first, then updates kept ones and adds new ones", async () => {
    db.respond("event_roles.select", ok([{ id: R1, name: "Driver" }, { id: R2, name: "Greeter" }]))
    db.respond("event_roles.delete", ok(null))
    db.respond("event_roles.update", ok(null))
    db.respond("event_roles.insert", ok(null))

    await syncEventRoles(supabase, EVENT_ID, [
      { name: "Cook", spots: 4 },
      { id: R2, name: "Greeter", spots: 1 },
    ])

    const order = db.queries.map((query) => query.operation)
    expect(order).toEqual(["select", "delete", "update", "insert"])
    expect(db.find("event_roles.delete")[0].chain).toContainEqual(["in", ["id", [R1]]])
    expect(argsOf(db.find("event_roles.update")[0], "update")?.[0]).toEqual({ name: "Greeter", spots: 1, position: 1 })
    expect(argsOf(db.find("event_roles.insert")[0], "insert")?.[0]).toEqual([
      { event_id: EVENT_ID, name: "Cook", spots: 4, position: 0 },
    ])
  })

  it("gives two renamed roles placeholder names first so a swap doesn't collide", async () => {
    db.respond("event_roles.select", ok([{ id: R1, name: "Driver" }, { id: R2, name: "Greeter" }]))
    db.respond("event_roles.update", ok(null), ok(null), ok(null), ok(null))

    await syncEventRoles(supabase, EVENT_ID, [
      { id: R1, name: "Greeter", spots: null },
      { id: R2, name: "Driver", spots: null },
    ])

    const updates = db.find("event_roles.update").map((query) => argsOf(query, "update")?.[0])
    expect(updates).toEqual([
      { name: `~${R1}` },
      { name: `~${R2}` },
      { name: "Greeter", spots: null, position: 0 },
      { name: "Driver", spots: null, position: 1 },
    ])
  })

  it("treats an id that isn't this event's as a new role", async () => {
    db.respond("event_roles.select", ok([]))
    db.respond("event_roles.insert", ok(null))
    await syncEventRoles(supabase, EVENT_ID, [{ id: R1, name: "Driver", spots: null }])
    expect(db.find("event_roles.update")).toHaveLength(0)
    expect(argsOf(db.find("event_roles.insert")[0], "insert")?.[0]).toEqual([
      { event_id: EVENT_ID, name: "Driver", spots: null, position: 0 },
    ])
  })

  it("throws a database error", async () => {
    db.respond("event_roles.select", { data: null, error: { code: "XX000", message: "boom" } })
    await expect(syncEventRoles(supabase, EVENT_ID, [])).rejects.toMatchObject({ code: "XX000" })
  })
})
