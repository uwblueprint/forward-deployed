/** `path` with where the user was headed (e.g. an invite link) as `?next=`, when there is one. */
export function withNext(path: string, next?: string): string {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}
