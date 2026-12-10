// Addresses on the staff manage page. File links go through Route Handlers beside the page,
// which check access and redirect to a fresh short-lived link, so the page never holds one.

export function staffEventHref(eventId: string): string {
  return `/admin/events/${eventId}`
}

export function eventDocumentHref(eventId: string, documentId: string): string {
  return `/admin/events/${eventId}/documents/${documentId}`
}

export function eventWaiverHref(eventId: string): string {
  return `/admin/events/${eventId}/waiver`
}

/** The file a volunteer uploaded as their answer to one sign-up question. */
export function registrationFileHref(eventId: string, registrationId: string, questionId: string): string {
  return `/admin/events/${eventId}/registrations/${registrationId}/files/${questionId}`
}
