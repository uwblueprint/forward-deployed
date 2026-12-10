import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { AnalyticsReport, CompletedEventRow } from "../api/report"
import { AnalyticsReportView } from "./AnalyticsReportView"
import { AnalyticsSkeleton } from "./AnalyticsSkeleton"

function row(overrides: Partial<CompletedEventRow> = {}): CompletedEventRow {
  return {
    id: "e1",
    title: "Book Donation Drive",
    starts_at: "2026-09-18T22:00:00.000Z",
    ends_at: "2026-09-19T00:00:00.000Z",
    location: "City Library",
    capacity: 15,
    registered: 12,
    attended: 10,
    volunteerHours: 20,
    ...overrides,
  }
}

function report(overrides: Partial<AnalyticsReport> = {}): AnalyticsReport {
  return { completedEvents: [row()], registeredVolunteers: 232, volunteerHours: 90, ...overrides }
}

describe("AnalyticsReportView", () => {
  it("titles the page and offers the CSV export", () => {
    render(<AnalyticsReportView report={report()} />)
    expect(screen.getByRole("heading", { level: 1, name: "Reporting & Analytics" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Export report" })).toHaveAttribute("href", "/admin/analytics/export")
  })

  it("shows the three totals, linking to where they come from", () => {
    render(<AnalyticsReportView report={report()} />)
    expect(screen.getByRole("link", { name: /Completed events/ })).toHaveAttribute("href", "/admin/events?view=past")
    const volunteers = screen.getByRole("link", { name: /Registered volunteers/ })
    expect(volunteers).toHaveAttribute("href", "/admin/volunteers")
    expect(volunteers).toHaveTextContent("232")
    const hours = screen.getByRole("link", { name: /Volunteer hours/ })
    expect(hours).toHaveAttribute("href", "/admin/events?view=past")
    expect(hours).toHaveTextContent("90")
  })

  it("lists each completed event with its date, place, status, signups and a Manage Event link", () => {
    render(<AnalyticsReportView report={report()} />)
    const table = screen.getByRole("table")
    const [, first] = within(table).getAllByRole("row")
    expect(within(first).getByText("Book Donation Drive")).toBeInTheDocument()
    expect(within(first).getByText("Friday, Sep 18")).toBeInTheDocument()
    expect(within(first).getByText("City Library")).toBeInTheDocument()
    expect(within(first).getByText("Completed")).toBeInTheDocument()
    expect(within(first).getByText("12 / 15")).toBeInTheDocument()
    expect(within(first).getByRole("link", { name: "Manage Event" })).toHaveAttribute("href", "/admin/events/e1")
  })

  it("shows the signup count alone for an event without a capacity", () => {
    render(<AnalyticsReportView report={report({ completedEvents: [row({ capacity: null, registered: 7 })] })} />)
    expect(within(screen.getByRole("table")).getByText("7")).toBeInTheDocument()
  })

  it("explains an empty report and offers no export", () => {
    render(<AnalyticsReportView report={report({ completedEvents: [], volunteerHours: 0 })} />)
    expect(screen.getByRole("heading", { name: "No completed events yet" })).toBeInTheDocument()
    expect(screen.queryByRole("table")).toBeNull()
    expect(screen.queryByRole("link", { name: "Export report" })).toBeNull()
  })
})

describe("AnalyticsSkeleton", () => {
  it("announces that the report is loading", () => {
    render(<AnalyticsSkeleton />)
    expect(screen.getByRole("status")).toHaveTextContent("Loading report")
  })
})
