/**
 * The event id from the route's params. Next's dev server can hand the
 * intercepted modal route (@modal/(.)[eventId]) its param with the
 * interception marker still on the front, one more after each recompile:
 * "(.)(.)<id>". Every event then opened as "Event not found". The id is what
 * follows the markers; a clean id passes through unchanged.
 */
export function eventIdParam(raw: string): string {
  return raw.replace(/^(?:\(\.{1,3}\))+/, "")
}
