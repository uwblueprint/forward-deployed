/** Domain types and contracts on top of the generated database.types.ts (`npm run db:types`). */
import type { Enums, Tables, TablesInsert } from "@/lib/supabase/database.types"

export type AppRole = Enums<"app_role">
export type VolunteerStatus = Enums<"volunteer_status">
export type Weekday = Enums<"weekday">
export type Shift = Enums<"shift">

export type Membership = Pick<Tables<"memberships">, "organization_id" | "role">

/** A user row with their organization membership, or null before they join one. */
export type User = Tables<"users"> & { membership: Membership | null }

export type Volunteer = Tables<"volunteers">
/** One cell of the availability grid - a day x shift pair a volunteer picked. */
export type VolunteerAvailabilitySlot = Pick<Tables<"volunteer_availability">, "weekday" | "shift">
/** A volunteer with their name and email from users, and their availability grid.
 * user is null if RLS hides the user row. */
export type VolunteerWithUser = Volunteer & {
  user: Pick<Tables<"users">, "first_name" | "last_name" | "email"> | null
  availability: VolunteerAvailabilitySlot[]
}
/** An event row, plus registration_count (spots taken), a computed column. */
export type Event = Tables<"events">

// The columns the API's grants let a signed-in user write. Any non-null
// consent_accepted_at records consent; the database sets the time.
// Availability isn't here: it lives in public.volunteer_availability, a
// separate table (one row per selected day x shift cell), not a column on
// volunteers.
type VolunteerProfile = Pick<
  TablesInsert<"volunteers">,
  | "phone"
  | "location"
  | "skills"
  | "emergency_contact_name"
  | "emergency_contact_phone"
  | "emergency_contact_relationship"
  | "consent_accepted_at"
>

export type VolunteerCreate = VolunteerProfile & Pick<TablesInsert<"volunteers">, "user_id">
export type VolunteerUpdate = VolunteerProfile

// The event columns staff can write; organization_id is set on create only.
type EventDetails = Pick<
  TablesInsert<"events">,
  | "status"
  | "title"
  | "description"
  | "category"
  | "location"
  | "requirements"
  | "starts_at"
  | "ends_at"
  | "capacity"
  | "registration_deadline"
  | "host_name"
  | "additional_directions"
  | "requires_approval"
  | "waitlist_enabled"
  | "cover_image_path"
  | "waiver_path"
>

export type EventCreate = EventDetails & Pick<TablesInsert<"events">, "organization_id">
export type EventUpdate = Partial<EventDetails>

export interface EventRepository {
  /** Events the signed-in user can see: published ones, plus drafts for staff and past ones they registered for. */
  getAll(): Promise<Event[]>
  getById(id: string): Promise<Event | null>
  create(input: EventCreate): Promise<Event>
  update(id: string, input: EventUpdate): Promise<Event>
}

export interface VolunteerRepository {
  /** Volunteers the signed-in user can see: their own profile, or their organization's for staff. */
  getAll(): Promise<Volunteer[]>
  /** Same rows as getAll, each with the volunteer's name and email. */
  getAllWithUser(): Promise<VolunteerWithUser[]>
  getById(id: string): Promise<Volunteer | null>
  create(input: VolunteerCreate): Promise<Volunteer>
  update(id: string, input: VolunteerUpdate): Promise<Volunteer>
}
