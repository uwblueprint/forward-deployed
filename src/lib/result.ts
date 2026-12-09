/**
 * What every server-side function returns: the data, or a typed reason it
 * couldn't be had. Each feature names its own error union and aliases this,
 * e.g. `type EventQueryResult<T> = Result<T, EventQueryError>`.
 */
export type Result<T, E> = { ok: true; data: T } | { ok: false; error: E }
