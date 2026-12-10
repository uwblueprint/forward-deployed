import { z } from "zod"

import { getUserRole } from "@/features/auth"
import type { Event } from "@/lib/adapters/types"
import { backendError } from "@/lib/server-errors"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export type StaffEventError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type StaffEventResult<T> = { ok: true; data: T } | { ok: false; error: StaffEventError }

// registration_count is a computed column, so it has to be asked for by name.
const EVENT_COLUMNS = "*, registration_count, pending_count"

async function staffClient() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (role !== "admin" && role !== "manager") return { ok: false as const, error: { type: "forbidden" as const } }
  return { ok: true as const, supabase, user }
}

/**
 * Plain server-side functions - not Server Actions. Call them from a Server
 * Component; do not add "use server" to this file.
 *
 * Staff-only (admin and manager). One event in any status, drafts included,
 * for the staff event page and the edit form. RLS scopes the read to the
 * caller's organization, so another organization's event, or a malformed id,
 * reads as not found.
 */
export async function getStaffEvent(eventId: string): Promise<StaffEventResult<Event>> {
  const staff = await staffClient()
  if (!staff.ok) return staff

  // guid, not uuid: Postgres accepts ids that aren't RFC 4122 variants.
  if (!z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }

  const { data, error } = await staff.supabase.from("events").select(EVENT_COLUMNS).eq("id", eventId).maybeSingle()
  if (error) return { ok: false, error: backendError("events/staffEvent", error) }
  if (!data) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data }
}

/**
 * Staff-only. The organization's event categories (Settings > Organization),
 * offered as suggestions in the event form. Reading settings is admin-only
 * elsewhere; managers create events too, so this reads just the one list.
 */
export async function getEventCategories(): Promise<StaffEventResult<string[]>> {
  const staff = await staffClient()
  if (!staff.ok) return staff

  const { data: membership, error: membershipError } = await staff.supabase
    .from("memberships")
    .select("organization_id")
    .eq("user_id", staff.user.id)
    .maybeSingle()
  if (membershipError) return { ok: false, error: backendError("events/staffEvent", membershipError) }
  if (!membership) return { ok: false, error: { type: "forbidden" } }

  const { data, error } = await staff.supabase
    .from("organizations")
    .select("settings")
    .eq("id", membership.organization_id)
    .maybeSingle()
  if (error) return { ok: false, error: backendError("events/staffEvent", error) }

  const settings = data?.settings
  const list =
    typeof settings === "object" && settings !== null && !Array.isArray(settings) ? settings.event_categories : undefined
  return { ok: true, data: Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [] }
}
