import type { PostgrestSingleResponse, SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/database.types"
import type { EventCreate, EventRepository, EventUpdate, VolunteerCreate, VolunteerRepository, VolunteerUpdate } from "../types"

/** Returns a client for the current request, e.g. createServerSupabaseClient. */
export type ClientFactory = () => Promise<SupabaseClient<Database>>

/** A query's rows, or its error thrown. */
function unwrap<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw result.error
  return result.data
}

const PAGE_SIZE = 1000

// Embeds users through volunteers_user_id_fkey, renamed to `user`.
const VOLUNTEER_WITH_USER_COLUMNS =
  "*, user:users(first_name, last_name, email), availability:volunteer_availability(weekday, shift)"

/** Volunteers through Supabase. RLS decides which rows the signed-in user can read or change. */
export class SupabaseVolunteerRepository implements VolunteerRepository {
  constructor(private readonly client: ClientFactory) {}

  async getAll() {
    return unwrap(await (await this.client()).from("volunteers").select().order("created_at"))
  }

  async getAllWithUser() {
    const client = await this.client()
    // The API returns at most a page of rows per request (max_rows in
    // supabase/config.toml), so read every page instead of silently stopping
    // at the first. The id keeps the order stable between pages.
    const rows = []
    for (let from = 0; ; from += PAGE_SIZE) {
      const data = unwrap(
        await client
          .from("volunteers")
          .select(VOLUNTEER_WITH_USER_COLUMNS)
          .order("created_at")
          .order("id")
          .range(from, from + PAGE_SIZE - 1)
      )
      rows.push(...data)
      if (data.length < PAGE_SIZE) return rows
    }
  }

  async getById(id: string) {
    return unwrap(await (await this.client()).from("volunteers").select().eq("id", id).maybeSingle())
  }

  async create(input: VolunteerCreate) {
    return unwrap(await (await this.client()).from("volunteers").insert(input).select().single())
  }

  async update(id: string, input: VolunteerUpdate) {
    return unwrap(await (await this.client()).from("volunteers").update(input).eq("id", id).select().single())
  }
}

// registration_count is a computed column, so it has to be asked for by name.
const EVENT_COLUMNS = "*, registration_count, pending_count"

/** Events through Supabase. RLS decides which rows the signed-in user can read or change. */
export class SupabaseEventRepository implements EventRepository {
  constructor(private readonly client: ClientFactory) {}

  async getAll() {
    return unwrap(await (await this.client()).from("events").select(EVENT_COLUMNS).order("starts_at"))
  }

  async getById(id: string) {
    return unwrap(await (await this.client()).from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle())
  }

  async create(input: EventCreate) {
    const data = unwrap(await (await this.client()).from("events").insert(input).select(EVENT_COLUMNS).single())
    // The count can't see the row being inserted, so it comes back null; a new event has none.
    return { ...data, registration_count: data.registration_count ?? 0 }
  }

  async update(id: string, input: EventUpdate) {
    return unwrap(await (await this.client()).from("events").update(input).eq("id", id).select(EVENT_COLUMNS).single())
  }
}
