import { beforeEach, describe, expect, it, vi } from "vitest"

type Result = { data: unknown; error: { message: string } | null }

const { mockGetUser, mockGetUserRole, queued, calls } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockGetUserRole: vi.fn(),
  queued: {} as Record<string, Result[]>,
  calls: [] as [string, string, unknown[]][],
}))

// A query on `table` that records its chain and resolves to the next queued result.
function query(table: string) {
  const chain: Record<string, unknown> = {
    then: (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => {
      const next = queued[table]?.shift()
      if (!next) return Promise.reject(new Error(`no result queued for ${table}`)).then(resolve, reject)
      return Promise.resolve(next).then(resolve, reject)
    },
  }
  for (const method of ["select", "eq", "in", "order", "range"]) {
    chain[method] = (...args: unknown[]) => {
      calls.push([table, method, args])
      return chain
    }
  }
  return chain
}

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: query })),
}))
vi.mock("@/lib/user-role", () => ({ getUserRole: (...args: unknown[]) => mockGetUserRole(...args) }))

import { listVolunteerAnswers } from "./volunteerAnswers"

const Q1 = "aaaaaaaa-0000-4000-8000-000000000001"
const Q2 = "aaaaaaaa-0000-4000-8000-000000000002"

function row(id: string, volunteerId: string, responses: Record<string, unknown>, questions: unknown[] = []) {
  return { id, volunteer_id: volunteerId, responses, questions }
}

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  for (const key of Object.keys(queued)) delete queued[key]
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
  mockGetUserRole.mockResolvedValue("manager")
})

describe("listVolunteerAnswers", () => {
  it("keeps each volunteer's latest answers, labelled with the questions they were asked", async () => {
    queued.applications = [
      {
        data: [
          row("a2", "v1", { [Q1]: true }, [{ id: Q1, field_name: "Do you drive?", field_type: "checkbox", options: [], required: false }]),
          row("a1", "v1", { [Q1]: false }, [{ id: Q1, field_name: "Drive?", field_type: "checkbox", options: [], required: false }]),
          row("a3", "v2", { [Q1]: false }, [{ id: Q1, field_name: "Do you drive?", field_type: "checkbox", options: [], required: false }]),
        ],
        error: null,
      },
    ]

    const result = await listVolunteerAnswers()

    expect(result).toEqual({
      ok: true,
      data: {
        questions: [{ id: Q1, question: "Do you drive?", fieldType: "checkbox" }],
        byVolunteer: { v1: { [Q1]: true }, v2: { [Q1]: false } },
      },
    })
    expect(calls).toContainEqual(["applications", "order", ["submitted_at", { ascending: false }]])
    expect(calls.some(([table]) => table === "custom_fields")).toBe(false)
  })

  it("labels answers saved before question snapshots with today's questions", async () => {
    queued.applications = [{ data: [row("a1", "v1", { [Q2]: "French", stray: "x" })], error: null }]
    queued.custom_fields = [{ data: [{ id: Q2, field_name: "Languages", field_type: "select" }], error: null }]

    const result = await listVolunteerAnswers()

    expect(result.ok && result.data.questions).toEqual([{ id: Q2, question: "Languages", fieldType: "select" }])
    expect(calls).toContainEqual(["custom_fields", "in", ["id", [Q2]]])
  })

  it("reads every page", async () => {
    const full = Array.from({ length: 1000 }, (_, i) => row(`a${i}`, `v${i}`, {}))
    queued.applications = [
      { data: full, error: null },
      { data: [row("last", "v-last", {})], error: null },
    ]

    const result = await listVolunteerAnswers()

    expect(result.ok && Object.keys(result.data.byVolunteer)).toHaveLength(1001)
    expect(calls.filter(([, method]) => method === "range").map(([, , args]) => args)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it("refuses volunteers before querying", async () => {
    mockGetUserRole.mockResolvedValue("volunteer")
    await expect(listVolunteerAnswers()).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(calls).toEqual([])
  })

  it("returns unauthenticated without a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(listVolunteerAnswers()).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })

  it("returns database errors as backend errors", async () => {
    queued.applications = [{ data: null, error: { message: "boom" } }]
    await expect(listVolunteerAnswers()).resolves.toMatchObject({ ok: false, error: { type: "backend" } })
  })
})
