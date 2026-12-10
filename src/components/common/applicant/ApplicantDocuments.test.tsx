import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { ApplicantDocuments } from "./ApplicantDocuments"

const waiverHref = (waiver: { id: string }) => `/waivers/${waiver.id}`

describe("ApplicantDocuments", () => {
  it("shows placeholders while the documents load", () => {
    const { container } = render(<ApplicantDocuments resume={undefined} waivers={undefined} waiverHref={waiverHref} />)
    expect(screen.getByRole("heading", { name: "Resume" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Waiver" })).toBeInTheDocument()
    expect(container.querySelectorAll("[data-slot='skeleton']")).toHaveLength(2)
  })

  it("says when there is nothing to show", () => {
    render(<ApplicantDocuments resume={null} waivers={[]} waiverHref={waiverHref} />)
    expect(screen.getByText("No resume was submitted.")).toBeInTheDocument()
    expect(screen.getByText("No signed waiver.")).toBeInTheDocument()
  })

  it("names the resume by its own name, or as a plain resume when that wasn't kept", () => {
    const { rerender } = render(
      <ApplicantDocuments resume={{ href: "/r", file: { name: "cv.pdf", size: null } }} waivers={[]} waiverHref={waiverHref} />
    )
    expect(screen.getByRole("link", { name: "cv.pdf, PDF (opens in a new tab)" })).toHaveAttribute("href", "/r")

    rerender(<ApplicantDocuments resume={{ href: "/r", file: null }} waivers={[]} waiverHref={waiverHref} />)
    expect(screen.getByRole("link", { name: "Resume, PDF (opens in a new tab)" })).toBeInTheDocument()
  })

  it("lists each signed waiver with when it was signed and for which event", () => {
    render(
      <ApplicantDocuments
        resume={null}
        waivers={[
          { id: "w2", fileName: null, fileSize: null, uploadedAt: "2026-11-12T12:00:00Z", eventTitle: "Food drive", isImage: true },
          { id: "w1", fileName: "agreement.pdf", fileSize: 40 * 1024, uploadedAt: "2026-11-01T12:00:00Z", eventTitle: null, isImage: false },
        ]}
        waiverHref={waiverHref}
      />
    )

    expect(screen.getByRole("link", { name: "Signed waiver, Image (opens in a new tab)" })).toHaveAttribute("href", "/waivers/w2")
    expect(screen.getByText("Signed Nov 12, 2026 for Food drive")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "agreement.pdf, PDF · 40 KB (opens in a new tab)" })).toBeInTheDocument()
    expect(screen.getByText("Signed Nov 1, 2026")).toBeInTheDocument()
  })

  it("says when the documents couldn't be loaded", () => {
    render(<ApplicantDocuments resume={undefined} waivers={undefined} waiverHref={waiverHref} error="Couldn't load documents." />)
    expect(screen.getByText("Couldn't load documents.")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Resume" })).not.toBeInTheDocument()
  })
})
