import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { EventCover } from "./EventCover"

vi.mock("@/lib/storage", () => ({
  publicFileUrl: (bucket: string, path: string | null) => (path ? `https://files.example/${bucket}/${path}` : null),
}))

describe("EventCover", () => {
  it("shows the event's cover from the public bucket, as decoration", () => {
    const { container } = render(<EventCover event={{ cover_image_path: "org-1/cover.jpg" }} />)
    const image = container.querySelector("img")!
    expect(image).toHaveAttribute("src", "https://files.example/event-covers/org-1/cover.jpg")
    expect(image).toHaveAttribute("alt", "")
  })

  it("falls back to the plain tile without one", () => {
    const { container } = render(<EventCover event={{ cover_image_path: null }} />)
    expect(container.querySelector('[data-slot="event-cover"]')).toBeNull()
    expect(container.firstChild).not.toBeNull()
  })
})
