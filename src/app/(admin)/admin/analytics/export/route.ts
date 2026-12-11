import { NextResponse } from "next/server"

import { completedEventsCsv, getAnalyticsReport } from "@/features/analytics"
import { unavailableResponse } from "@/lib/file-route"

/** The completed-events report as a CSV download. Staff only; everyone else gets the same 404. */
export async function GET() {
  const result = await getAnalyticsReport()
  if (!result.ok) return unavailableResponse(result.error, "This report isn't available.")

  return new NextResponse(completedEventsCsv(result.data.completedEvents), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="completed-events.csv"',
      "Cache-Control": "no-store",
    },
  })
}
