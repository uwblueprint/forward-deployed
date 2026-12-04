import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { ROLE_DESCRIPTIONS, RoleExplainer } from "./RoleExplainer"

describe("RoleExplainer", () => {
  it("renders a description for every role", () => {
    render(<RoleExplainer />)

    expect(screen.getByText("Admin")).toBeInTheDocument()
    expect(screen.getByText("Manager")).toBeInTheDocument()
    expect(screen.getByText("Volunteer")).toBeInTheDocument()
    expect(screen.getByText(ROLE_DESCRIPTIONS.admin)).toBeInTheDocument()
    expect(screen.getByText(ROLE_DESCRIPTIONS.manager)).toBeInTheDocument()
    expect(screen.getByText(ROLE_DESCRIPTIONS.volunteer)).toBeInTheDocument()
  })
})
