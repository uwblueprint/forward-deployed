import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs"

function LineTabs({ disableArchived = false }: { disableArchived?: boolean }) {
  return (
    <Tabs defaultValue="pending">
      <TabsList variant="line" aria-label="Filter by status">
        <TabsTrigger value="pending">
          Pending <span>3</span>
        </TabsTrigger>
        <TabsTrigger value="approved">Approved</TabsTrigger>
        <TabsTrigger value="archived" disabled={disableArchived}>
          Archived
        </TabsTrigger>
      </TabsList>
      <TabsContent value="pending">Pending list</TabsContent>
      <TabsContent value="approved">Approved list</TabsContent>
      <TabsContent value="archived">Archived list</TabsContent>
    </Tabs>
  )
}

describe("Tabs (line variant)", () => {
  it("exposes a labelled tab list with the active tab selected", () => {
    render(<LineTabs />)
    expect(screen.getByRole("tablist", { name: "Filter by status" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Pending 3" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("tab", { name: "Approved" })).toHaveAttribute("aria-selected", "false")
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Pending list")
  })

  it("switches panels on click", async () => {
    const user = userEvent.setup()
    render(<LineTabs />)
    await user.click(screen.getByRole("tab", { name: "Approved" }))
    expect(screen.getByRole("tab", { name: "Approved" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Approved list")
  })

  it("moves between tabs with the arrow keys", async () => {
    const user = userEvent.setup()
    render(<LineTabs />)
    await user.tab()
    expect(screen.getByRole("tab", { name: "Pending 3" })).toHaveFocus()
    await user.keyboard("{ArrowRight}")
    expect(screen.getByRole("tab", { name: "Approved" })).toHaveFocus()
  })

  it("does not activate a disabled tab", async () => {
    const user = userEvent.setup()
    render(<LineTabs disableArchived />)
    const archived = screen.getByRole("tab", { name: "Archived" })
    expect(archived).toHaveAttribute("aria-disabled", "true")
    await user.click(archived)
    expect(archived).toHaveAttribute("aria-selected", "false")
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Pending list")
  })
})
