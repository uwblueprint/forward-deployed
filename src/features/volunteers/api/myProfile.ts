import type { VolunteerAvailabilitySlot } from "@/lib/adapters"
import { backendError } from "@/lib/server-errors"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export type MyProfileError = { type: "unauthenticated" } | { type: "backend"; message: string }

export type MyProfileResult<T> = { ok: true; data: T } | { ok: false; error: MyProfileError }

export interface MyProfile {
  userId: string
  firstName: string
  lastName: string
  email: string
  /** Null until the volunteer has filled in the first onboarding steps. */
  details: { phone: string; location: string; availability: VolunteerAvailabilitySlot[] } | null
}

/**
 * Plain server-side function - not a Server Action. Call it from a Server
 * Component; do not add "use server" here.
 *
 * What the signed-in person can change about themselves on the Profile page.
 */
export async function getMyProfile(): Promise<MyProfileResult<MyProfile>> {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const [person, volunteer] = await Promise.all([
    supabase.from("users").select("first_name, last_name, email").eq("id", user.id).maybeSingle(),
    supabase
      .from("volunteers")
      .select("phone, location, availability:volunteer_availability(weekday, shift)")
      .eq("user_id", user.id)
      .maybeSingle(),
  ])

  const failed = person.error ?? volunteer.error
  if (failed) return { ok: false, error: backendError("volunteers/myProfile", failed) }

  return {
    ok: true,
    data: {
      userId: user.id,
      firstName: person.data?.first_name ?? "",
      lastName: person.data?.last_name ?? "",
      email: person.data?.email ?? user.email ?? "",
      details: volunteer.data
        ? {
            phone: volunteer.data.phone ?? "",
            location: volunteer.data.location ?? "",
            availability: volunteer.data.availability,
          }
        : null,
    },
  }
}
