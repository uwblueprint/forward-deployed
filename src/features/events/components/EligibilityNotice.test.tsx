import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EligibilityNotice } from "./EligibilityNotice"

describe("EligibilityNotice", () => {
  it.each([
    ["rejected", "Only approved volunteers can register for events.", "Apply Again", "/volunteers/onboarding?reapply=1"],
    ["pending", "still under review", "View your application", "/volunteers/onboarding"],
    [null, "Finish your volunteer application", "Finish your application", "/volunteers/onboarding"],
  ] as const)("tells a %s volunteer why, with a link to their application", (status, text, label, href) => {
    render(<EligibilityNotice status={status} />)

    expect(screen.getByText(new RegExp(text))).toBeInTheDocument()
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", href)
    // It is there on load, not news to announce.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("renders nothing for an approved volunteer", () => {
    const { container } = render(<EligibilityNotice status="approved" />)

    expect(container).toBeEmptyDOMElement()
  })
})
