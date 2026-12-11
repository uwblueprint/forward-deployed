/**
 * `next` when it is a same-site path ("/foo/bar"), else `fallback`. Use for any
 * redirect target read from a URL, since those are attacker-controlled.
 * Rejects absolute URLs, protocol-relative ones ("//evil.com"), the backslash
 * form some browsers also read that way ("/\evil.com"), and whitespace or
 * control characters: browsers strip tabs and newlines, so "/\t/evil.com"
 * would become protocol-relative too.
 */
export function getSafeRedirectPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\s\x00-\x1f]/.test(next)) {
    return fallback;
  }
  return next;
}
