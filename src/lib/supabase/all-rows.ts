// The API returns at most this many rows per request (max_rows in supabase/config.toml).
const PAGE_SIZE = 1000

type PageError = { code: string; message: string }

/**
 * Reads every row of a query, a page at a time. The API cuts a result off at
 * PAGE_SIZE rows without an error, so stopping at the first page would
 * quietly drop the rest. The query needs a stable order across pages.
 *
 *   const { data, error } = await allRows((from, to) => supabase.from("volunteers").select("id").order("id").range(from, to))
 */
export async function allRows<T, E extends PageError>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: E | null }>
): Promise<{ data: T[]; error: E | null }> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) return { data: [], error }
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null }
  }
}
