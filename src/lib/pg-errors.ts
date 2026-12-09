// Postgres error codes (SQLSTATE) the server-side functions translate into typed errors.

/** A unique index or constraint already has this value. */
export const UNIQUE_VIOLATION = "23505"
/** A check constraint refused the row. */
export const CHECK_VIOLATION = "23514"
/** A row-level security policy refused the write. */
export const RLS_VIOLATION = "42501"
