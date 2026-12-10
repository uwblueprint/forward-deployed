import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { InfoIcon } from "lucide-react"
import { describe, expect, it, vi } from "vitest"

import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert"
import { Button } from "./button"

describe("Alert", () => {
  it.each(["default", "destructive", "warning", "brand", "success", "info"] as const)(
    "renders the %s variant as an alert with its title and description",
    (variant) => {
      render(
        <Alert variant={variant}>
          <InfoIcon aria-hidden />
          <AlertTitle>Heads up</AlertTitle>
          <AlertDescription>Something changed.</AlertDescription>
        </Alert>
      )
      const alert = screen.getByRole("alert")
      expect(alert).toHaveAttribute("data-variant", variant)
      expect(alert).toHaveTextContent("Heads upSomething changed.")
    }
  )

  it("is the default variant when none is given", () => {
    render(
      <Alert>
        <AlertDescription>Saved.</AlertDescription>
      </Alert>
    )
    expect(screen.getByRole("alert")).toHaveAttribute("data-variant", "default")
  })

  it("lets a caller inside a live region drop the alert role", () => {
    render(
      <Alert role={undefined} variant="success">
        <AlertDescription>Registered.</AlertDescription>
      </Alert>
    )
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.getByText("Registered.")).toBeInTheDocument()
  })

  it("puts its action buttons inside the alert, after the text", async () => {
    const onEnable = vi.fn()
    render(
      <Alert variant="brand">
        <AlertTitle>Notifications are off</AlertTitle>
        <AlertDescription>Turn them on to hear about new events.</AlertDescription>
        <AlertAction>
          <Button variant="outline" onClick={onEnable}>
            Enable
          </Button>
        </AlertAction>
      </Alert>
    )
    const alert = screen.getByRole("alert")
    const button = screen.getByRole("button", { name: "Enable" })
    expect(alert).toContainElement(button)
    expect(alert.lastElementChild).toContainElement(button)

    await userEvent.setup().click(button)
    expect(onEnable).toHaveBeenCalledOnce()
  })
})
