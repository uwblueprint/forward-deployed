const STORAGE_PREFIX = "wizard-draft:"

/**
 * Drafts expire after a day: onboarding drafts hold personal data (phone,
 * location, emergency contact), which shouldn't sit in localStorage on a
 * shared computer after someone abandons the form.
 */
const DEFAULT_DRAFT_TTL_MS = 24 * 60 * 60 * 1000

interface StoredDraft<T> {
  savedAt: number
  values: T
}

function storageKey(formId: string): string {
  return `${STORAGE_PREFIX}${formId}`
}

function isStoredDraft(value: unknown): value is StoredDraft<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "savedAt" in value &&
    typeof (value as { savedAt: unknown }).savedAt === "number" &&
    "values" in value
  )
}

/**
 * The saved draft for `formId`, or undefined when there is none, it is
 * unreadable or older than `ttlMs`, or storage is unavailable. An expired
 * draft is also removed.
 */
export function loadDraft<T>(formId: string, ttlMs: number = DEFAULT_DRAFT_TTL_MS): T | undefined {
  if (typeof window === "undefined") return undefined

  try {
    const raw = window.localStorage.getItem(storageKey(formId))
    if (raw === null) return undefined

    const parsed: unknown = JSON.parse(raw)
    if (!isStoredDraft(parsed)) return undefined

    if (Date.now() - parsed.savedAt > ttlMs) {
      clearDraft(formId)
      return undefined
    }

    return parsed.values as T
  } catch {
    return undefined
  }
}

/** Saves a draft, stamped so loadDraft can expire it. Does nothing when storage is unavailable. */
export function saveDraft<T>(formId: string, values: T): void {
  if (typeof window === "undefined") return

  try {
    const record: StoredDraft<T> = { savedAt: Date.now(), values }
    window.localStorage.setItem(storageKey(formId), JSON.stringify(record))
  } catch {
    // Best-effort persistence; losing the draft is preferable to crashing the form.
  }
}

/** Removes a saved draft for the given formId, e.g. after a successful submit. */
export function clearDraft(formId: string): void {
  if (typeof window === "undefined") return

  try {
    window.localStorage.removeItem(storageKey(formId))
  } catch {
    // Best-effort; nothing to recover from here.
  }
}

/**
 * Removes every saved draft in this browser. Called on sign-out, so the next
 * person on a shared computer never finds someone else's half-filled form.
 */
export function clearAllDrafts(): void {
  if (typeof window === "undefined") return

  try {
    const keys = Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i))
    for (const key of keys) {
      if (key?.startsWith(STORAGE_PREFIX)) window.localStorage.removeItem(key)
    }
  } catch {
    // Best-effort; nothing to recover from here.
  }
}
