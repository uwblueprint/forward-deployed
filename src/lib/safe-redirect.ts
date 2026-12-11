/**
 * A search param's first value. A repeated param (`?next=/a&next=/b`) reaches
 * a page as a list; the first one wins.
 */
export function firstSearchParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * `next` when it is a same-site path ("/foo/bar"), else `fallback`. Use for any
 * redirect target read from a URL, since those are attacker-controlled.
 * Rejects absolute URLs, protocol-relative ones ("//evil.com"), the backslash
 * form some browsers also read that way ("/\evil.com"), and whitespace or
 * control characters: browsers strip tabs and newlines, so "/\t/evil.com"
 * would become protocol-relative too. A repeated `next` is judged by its
 * first value.
 */
export function getSafeRedirectPath(next: string | string[] | null | undefined, fallback: string): string {
  const path = firstSearchParam(next ?? undefined);
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\") || /[\s\x00-\x1f]/.test(path)) {
    return fallback;
  }
  return path;
}
