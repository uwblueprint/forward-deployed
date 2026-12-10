import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { removeUnusedFiles, copy } = vi.hoisted(() => ({ removeUnusedFiles: vi.fn(), copy: vi.fn() }))
vi.mock("./eventFiles", () => ({ removeUnusedFiles }))

import { insertEventDocuments, syncEventDocuments } from "./eventDocuments"

const ORG = "org-1"
const D1 = "70000000-0000-4000-8000-000000000001"
const D2 = "70000000-0000-4000-8000-000000000002"
const db = createQueryMock()
const storageFrom = vi.fn(() => ({ copy }))
const supabase = { from: (table: string) => db.from(table), storage: { from: storageFrom } } as never
const ok = (data: unknown) => ({ data, error: null })
const upload = { title: "Parking map", path: `${ORG}/map.pdf`, size: 2048 }

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  copy.mockResolvedValue({ data: {}, error: null })
})

describe("insertEventDocuments", () => {
  it("attaches the upload to the first event and a copy to every other date", async () => {
    db.respond("event_documents.insert", ok(null))
    await insertEventDocuments(supabase, ORG, ["e1", "e2"], [upload])

    expect(storageFrom).toHaveBeenCalledWith("event-documents")
    expect(copy).toHaveBeenCalledTimes(1)
    const [from, to] = copy.mock.calls[0]
    expect(from).toBe(upload.path)
    expect(to).toMatch(new RegExp(`^${ORG}/[0-9a-f-]{36}\\.pdf$`))
    expect(argsOf(db.find("event_documents.insert")[0], "insert")?.[0]).toEqual([
      { event_id: "e1", organization_id: ORG, title: "Parking map", storage_path: upload.path, file_size: 2048 },
      { event_id: "e2", organization_id: ORG, title: "Parking map", storage_path: to, file_size: 2048 },
    ])
  })

  it("throws when a copy fails, before inserting anything", async () => {
    copy.mockResolvedValue({ data: null, error: { message: "not found" } })
    await expect(insertEventDocuments(supabase, ORG, ["e1", "e2"], [upload])).rejects.toMatchObject({
      message: "not found",
    })
    expect(db.find("event_documents.insert")).toHaveLength(0)
  })
})

describe("syncEventDocuments", () => {
  it("removes left-out documents and their files, renames kept ones and attaches uploads", async () => {
    db.respond(
      "event_documents.select",
      ok([
        { id: D1, title: "Old map", storage_path: `${ORG}/old.pdf` },
        { id: D2, title: "Agenda", storage_path: `${ORG}/agenda.pdf` },
      ])
    )
    db.respond("event_documents.delete", ok(null))
    db.respond("event_documents.update", ok(null))
    db.respond("event_documents.insert", ok(null))

    await syncEventDocuments(
      supabase,
      ORG,
      "e1",
      [{ id: D2, title: "Day agenda" }, { title: upload.title, path: upload.path }],
      [upload]
    )

    expect(db.find("event_documents.delete")[0].chain).toContainEqual(["in", ["id", [D1]]])
    expect(removeUnusedFiles).toHaveBeenCalledWith(supabase, "document", [`${ORG}/old.pdf`])
    const [update] = db.find("event_documents.update")
    expect(argsOf(update, "update")?.[0]).toEqual({ title: "Day agenda" })
    expect(update.chain).toContainEqual(["eq", ["id", D2]])
    expect(argsOf(db.find("event_documents.insert")[0], "insert")?.[0]).toEqual([
      { event_id: "e1", organization_id: ORG, title: "Parking map", storage_path: upload.path, file_size: 2048 },
    ])
  })

  it("leaves unchanged documents alone", async () => {
    db.respond("event_documents.select", ok([{ id: D1, title: "Map", storage_path: `${ORG}/m.pdf` }]))
    await syncEventDocuments(supabase, ORG, "e1", [{ id: D1, title: "Map" }], [])
    expect(db.queries.map((query) => query.operation)).toEqual(["select"])
    expect(removeUnusedFiles).not.toHaveBeenCalled()
  })
})
