import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { PlusIcon } from "lucide-react"
import { describe, expect, it } from "vitest"

import { Button } from "./button"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip"

function Example() {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={0}
        render={<Button variant="outline" size="icon" aria-label="Add to library" />}
      >
        <PlusIcon aria-hidden />
      </TooltipTrigger>
      <TooltipContent>Add to library</TooltipContent>
    </Tooltip>
  )
}

describe("Tooltip", () => {
  it("shows nothing until the trigger is hovered, then shows the hint", async () => {
    const user = userEvent.setup()
    render(<Example />)
    const trigger = screen.getByRole("button", { name: "Add to library" })
    expect(screen.queryByText("Add to library")).not.toBeInTheDocument()

    await user.hover(trigger)
    expect(await screen.findByText("Add to library")).toBeInTheDocument()

    await user.unhover(trigger)
    await waitFor(() => expect(screen.queryByText("Add to library")).not.toBeInTheDocument())
  })

  it("opens when the trigger gets keyboard focus", async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.tab()
    expect(screen.getByRole("button", { name: "Add to library" })).toHaveFocus()
    expect(await screen.findByText("Add to library")).toBeInTheDocument()
  })
})
