import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/database.types"

import type { EventRoleDraft } from "../schemas/eventSchema"

/** Adds the same roles to each new event (every date of a new series), in one insert. Throws on a database error. */
export async function insertEventRoles(supabase: SupabaseClient<Database>, eventIds: string[], roles: EventRoleDraft[]) {
  if (roles.length === 0 || eventIds.length === 0) return
  const rows = eventIds.flatMap((eventId) =>
    roles.map((role, index) => ({ event_id: eventId, name: role.name, spots: role.spots, position: index }))
  )
  const { error } = await supabase.from("event_roles").insert(rows)
  if (error) throw error
}

/**
 * Makes the event's roles exactly `roles`, in that order. Removing a role
 * keeps its volunteers registered, with no role (the database clears it).
 * Removals go first, so a role can be removed and a new one with the same
 * name added in one save. An id that isn't one of this event's roles is
 * treated as a new role. Throws on a database error.
 */
export async function syncEventRoles(supabase: SupabaseClient<Database>, eventId: string, roles: EventRoleDraft[]) {
  const { data: current, error: readError } = await supabase.from("event_roles").select("id, name").eq("event_id", eventId)
  if (readError) throw readError

  const currentIds = new Set((current ?? []).map((row) => row.id))
  const kept = roles.filter((role) => role.id && currentIds.has(role.id))
  const keptIds = new Set(kept.map((role) => role.id))
  const removed = [...currentIds].filter((id) => !keptIds.has(id))

  if (removed.length > 0) {
    const { error } = await supabase.from("event_roles").delete().eq("event_id", eventId).in("id", removed)
    if (error) throw error
  }

  // Two kept roles swapping names would collide on the unique name midway, so
  // renamed ones first take a placeholder name.
  const renamed = kept.filter((role) => current?.find((row) => row.id === role.id)?.name !== role.name)
  for (const role of renamed.length > 1 ? renamed : []) {
    const { error } = await supabase
      .from("event_roles")
      .update({ name: `~${role.id}` })
      .eq("id", role.id!)
      .eq("event_id", eventId)
    if (error) throw error
  }

  const added: { event_id: string; name: string; spots: number | null; position: number }[] = []
  for (const [index, role] of roles.entries()) {
    if (role.id && keptIds.has(role.id)) {
      const { error } = await supabase
        .from("event_roles")
        .update({ name: role.name, spots: role.spots, position: index })
        .eq("id", role.id)
        .eq("event_id", eventId)
      if (error) throw error
    } else {
      added.push({ event_id: eventId, name: role.name, spots: role.spots, position: index })
    }
  }
  if (added.length > 0) {
    const { error } = await supabase.from("event_roles").insert(added)
    if (error) throw error
  }
}
