import type { EventRegistration } from "../api/eventRegistrations"

/** Test fixture: a registered sign-up for event "e1" by "{first} Chen". */
export function testRegistration(id: string, first: string, overrides: Partial<EventRegistration> = {}): EventRegistration {
  return {
    id,
    event_id: "e1",
    status: "registered",
    attendance_status: null,
    hours: null,
    role_id: null,
    custom_responses: {},
    questions: [],
    created_at: "2026-11-10T15:00:00.000Z",
    updated_at: "2026-11-10T15:00:00.000Z",
    volunteer: { id: `v-${id}`, user: { first_name: first, last_name: "Chen", email: `${first.toLowerCase()}@example.com` } },
    ...overrides,
  } as EventRegistration
}
