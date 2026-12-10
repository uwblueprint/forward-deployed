"use server"

import type { Event, VolunteerStatus } from "@/lib/adapters"

import type { EventStatus } from "../utils/eventState"
import { getEventDetails, getMyVolunteerStatus } from "./eventDetails"
import type { EventDetails, EventDetailsResult, VolunteerStatusResult } from "./eventDetails"
import { changeEventStatus } from "./eventLifecycle"
import type { EventTransitionResult } from "./eventLifecycle"
import { getEventRegistrations, setAttendance, setAttendanceBulk, setAttendanceHours } from "./eventRegistrations"
import type {
  AttendanceStatus,
  EventRegistration,
  EventRegistrationsFilter,
  EventRegistrationsResult,
} from "./eventRegistrations"
import { getEvents, getMyEvents, getOpportunities } from "./events"
import type { EventQueryResult, MyEvents, MyEventsResult, OpportunityFilters, StaffEventFilters } from "./events"
import { createEvent, updateEvent } from "./manageEvents"
import type { EventMutationResult, SavedEvent } from "./manageEvents"
import { discardEventFile, prepareEventFileUpload } from "./eventFiles"
import type { EventFileUpload } from "./eventFiles"
import { getEventResources } from "./eventResources"
import type { EventResources, EventResourcesResult } from "./eventResources"
import { publishEventSeries } from "./eventSeries"
import { cancelRegistration, registerForEvent } from "./registrations"
import type {
  EventCancellationResult,
  EventRegistrationResult,
  RegistrationExtras,
  RegistrationOutcome,
} from "./registrations"
import { prepareRegistrationUpload } from "./volunteerEventFiles"
import type { RegistrationUpload, VolunteerEventFileResult } from "./volunteerEventFiles"
import { addVolunteerToEvent, getVolunteersToAdd } from "./staffRegistrations"
import type { AddVolunteerOptions, AddVolunteerResult } from "./staffRegistrations"
import { getVolunteerHome, type VolunteerHome, type VolunteerHomeResult } from "./volunteerHome"
import { sendEventBlast } from "./eventBlasts"
import type { EventBlastsResult, SentBlast } from "./eventBlasts"
import { reviewRegistrations, setRegistrationRole } from "./registrationReview"
import type { RegistrationReviewResult, ReviewDecision, ReviewOutcome } from "./registrationReview"

/**
 * Server Action wrappers so a Client Component can call these directly. The
 * volunteer event screens (src/app/(volunteer)/events) use the opportunity,
 * event-details, volunteer-status, register, and cancel actions.
 */

export async function registerForEventAction(
  eventId: string,
  responses: unknown = {},
  extras: RegistrationExtras = {}
): Promise<EventRegistrationResult<RegistrationOutcome>> {
  return registerForEvent(eventId, responses, extras)
}

/** Signs a one-time upload for a file the volunteer attaches while signing up (an answer, or their signed waiver). */
export async function prepareRegistrationUploadAction(
  input: unknown
): Promise<VolunteerEventFileResult<RegistrationUpload>> {
  return prepareRegistrationUpload(input)
}

export async function cancelRegistrationAction(
  registrationId: string
): Promise<EventCancellationResult<{ id: string }>> {
  return cancelRegistration(registrationId)
}

export async function getOpportunitiesAction(
  filters: OpportunityFilters = {}
): Promise<EventQueryResult<Event[]>> {
  return getOpportunities(filters)
}

export async function getEventDetailsAction(eventId: string): Promise<EventDetailsResult<EventDetails>> {
  return getEventDetails(eventId)
}

export async function getMyVolunteerStatusAction(): Promise<VolunteerStatusResult<VolunteerStatus | null>> {
  return getMyVolunteerStatus()
}

export async function getMyEventsAction(): Promise<MyEventsResult<MyEvents>> {
  return getMyEvents()
}

export async function getEventsAction(filters: StaffEventFilters = {}): Promise<EventQueryResult<Event[]>> {
  return getEvents(filters)
}

export async function changeEventStatusAction(
  eventId: string,
  status: EventStatus
): Promise<EventTransitionResult<Event>> {
  return changeEventStatus(eventId, status)
}

export async function createEventAction(input: unknown): Promise<EventMutationResult<SavedEvent>> {
  return createEvent(input)
}

export async function updateEventAction(id: string, input: unknown): Promise<EventMutationResult<SavedEvent>> {
  return updateEvent(id, input)
}

export async function getEventRegistrationsAction(
  eventId: string,
  filter: EventRegistrationsFilter = {}
): Promise<EventRegistrationsResult<EventRegistration[]>> {
  return getEventRegistrations(eventId, filter)
}

export async function setAttendanceAction(
  registrationId: string,
  attendance: AttendanceStatus
): Promise<EventRegistrationsResult<EventRegistration>> {
  return setAttendance(registrationId, attendance)
}

export async function getVolunteerHomeAction(): Promise<VolunteerHomeResult<VolunteerHome>> {
  return getVolunteerHome()
}

export async function setAttendanceBulkAction(
  eventId: string,
  registrationIds: string[],
  attendance: AttendanceStatus
): Promise<EventRegistrationsResult<{ updated: number }>> {
  return setAttendanceBulk(eventId, registrationIds, attendance)
}

export async function getVolunteersToAddAction(eventId: string): Promise<AddVolunteerResult<AddVolunteerOptions>> {
  return getVolunteersToAdd(eventId)
}

export async function addVolunteerToEventAction(
  eventId: string,
  volunteerId: string,
  responses: unknown = {},
  roleId: string | null = null
): Promise<AddVolunteerResult<{ id: string }>> {
  return addVolunteerToEvent(eventId, volunteerId, responses, roleId)
}

export async function setAttendanceHoursAction(
  registrationId: string,
  hours: number | null
): Promise<EventRegistrationsResult<{ id: string; hours: number | null }>> {
  return setAttendanceHours(registrationId, hours)
}

export async function reviewRegistrationsAction(
  eventId: string,
  registrationIds: string[],
  decision: ReviewDecision
): Promise<RegistrationReviewResult<ReviewOutcome>> {
  return reviewRegistrations(eventId, registrationIds, decision)
}

export async function setRegistrationRoleAction(
  registrationId: string,
  roleId: string | null
): Promise<RegistrationReviewResult<{ id: string; role_id: string | null }>> {
  return setRegistrationRole(registrationId, roleId)
}

export async function sendEventBlastAction(eventId: string, input: unknown): Promise<EventBlastsResult<SentBlast>> {
  return sendEventBlast(eventId, input)
}

/** Signs a one-time upload for an event's cover, a document or its blank waiver (staff). */
export async function prepareEventFileUploadAction(
  kind: unknown,
  file: unknown
): Promise<EventMutationResult<EventFileUpload>> {
  return prepareEventFileUpload(kind, file)
}

/** Removes an upload the event form no longer wants, while nothing uses it (staff). */
export async function discardEventFileAction(kind: unknown, path: unknown): Promise<EventMutationResult<{ path: string }>> {
  return discardEventFile(kind, path)
}

/** Publishes every upcoming draft in a repeating series (staff). */
export async function publishEventSeriesAction(seriesId: string): Promise<EventMutationResult<{ published: number }>> {
  return publishEventSeries(seriesId)
}

/** The event's roles, documents and series, for the View Event preview (staff). */
export async function getEventResourcesAction(eventId: string): Promise<EventResourcesResult<EventResources>> {
  return getEventResources(eventId)
}
