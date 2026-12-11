/**
 * True for a plain `{}` object: not an array, Map, Set, Date or other class
 * instance. Checked before storing a value as-is in a jsonb column, where
 * `JSON.stringify(new Set([...]))` would silently save `"{}"`.
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype
}
