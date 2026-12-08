import { NextResponse } from "next/server"

import { completedEventsCsv, getAnalyticsReport } from "@/features/analytics"

/** The completed-events report as a CSV download. Staff only; everyone else gets the same 404. */
export async function GET() {
  const result = await getAnalyticsReport()

  if (!result.ok) {
    if (result.error.type === "backend") {
      return new NextResponse("Something went wrong. Please try again.", { status: 500 })
    }
    return new NextResponse("This report isn't available.", { status: 404 })
  }

  return new NextResponse(completedEventsCsv(result.data.completedEvents), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="completed-events.csv"',
      "Cache-Control": "no-store",
    },
  })
}
