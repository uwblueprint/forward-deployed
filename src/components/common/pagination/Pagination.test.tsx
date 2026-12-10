import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Pagination, paginationRange } from "./Pagination"

// Visible labels of the page controls, with "…" for an ellipsis.
function pageLabels() {
  const nav = screen.getByRole("navigation", { name: "Pagination" })
  return within(nav)
    .getAllByRole("listitem")
    .slice(1, -1)
    .map((item) => item.textContent || "…")
}

describe("paginationRange", () => {
  it("lists every page when they all fit", () => {
    expect(paginationRange(1, 1)).toEqual([1])
    expect(paginationRange(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it("treats a page count below 1 as one page", () => {
    expect(paginationRange(1, 0)).toEqual([1])
  })

  it("folds the far end near the start", () => {
    expect(paginationRange(1, 10)).toEqual([1, 2, 3, 4, 5, "end-ellipsis", 10])
    expect(paginationRange(4, 10)).toEqual([1, 2, 3, 4, 5, "end-ellipsis", 10])
  })

  it("folds both sides in the middle", () => {
    expect(paginationRange(5, 10)).toEqual([1, "start-ellipsis", 4, 5, 6, "end-ellipsis", 10])
  })

  it("folds the near end close to the last page", () => {
    expect(paginationRange(7, 10)).toEqual([1, "start-ellipsis", 6, 7, 8, 9, 10])
    expect(paginationRange(10, 10)).toEqual([1, "start-ellipsis", 6, 7, 8, 9, 10])
  })

  it("widens the window with more siblings", () => {
    expect(paginationRange(10, 20, 2)).toEqual([1, "start-ellipsis", 8, 9, 10, 11, 12, "end-ellipsis", 20])
  })
})

describe("Pagination", () => {
  describe("with onPageChange", () => {
    it("marks the current page and reports the page picked", async () => {
      const user = userEvent.setup()
      const onPageChange = vi.fn()
      render(<Pagination page={2} pageCount={3} onPageChange={onPageChange} />)

      expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page")
      expect(screen.getByRole("button", { name: "Page 1" })).not.toHaveAttribute("aria-current")

      await user.click(screen.getByRole("button", { name: "Page 3" }))
      expect(onPageChange).toHaveBeenLastCalledWith(3)
      await user.click(screen.getByRole("button", { name: "Previous" }))
      expect(onPageChange).toHaveBeenLastCalledWith(1)
      await user.click(screen.getByRole("button", { name: "Next" }))
      expect(onPageChange).toHaveBeenLastCalledWith(3)
    })

    it("disables Previous on the first page and Next on the last", () => {
      const { rerender } = render(<Pagination page={1} pageCount={3} onPageChange={() => {}} />)
      expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled()
      expect(screen.getByRole("button", { name: "Next" })).toBeEnabled()

      rerender(<Pagination page={3} pageCount={3} onPageChange={() => {}} />)
      expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled()
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
    })

    it("can be operated from the keyboard", async () => {
      const user = userEvent.setup()
      const onPageChange = vi.fn()
      render(<Pagination page={1} pageCount={2} onPageChange={onPageChange} />)

      // Previous is disabled, so the first stop is page 1.
      await user.tab()
      expect(screen.getByRole("button", { name: "Page 1" })).toHaveFocus()
      await user.tab()
      await user.keyboard("{Enter}")
      expect(onPageChange).toHaveBeenCalledWith(2)
    })

    it("disables every control when disabled", () => {
      render(<Pagination page={2} pageCount={3} onPageChange={() => {}} disabled />)
      for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled()
    })

    it("shows an ellipsis that is not announced or focusable", () => {
      render(<Pagination page={5} pageCount={10} onPageChange={() => {}} />)
      expect(pageLabels()).toEqual(["1", "…", "4", "5", "6", "…", "10"])
      // Previous, Next and the five page numbers; the ellipses are not controls.
      expect(screen.getAllByRole("button")).toHaveLength(7)
    })
  })

  describe("with getPageHref", () => {
    const href = (page: number) => `/items?page=${page}`

    it("renders links to each page and to the neighbours", () => {
      render(<Pagination page={2} pageCount={3} getPageHref={href} />)
      expect(screen.getByRole("link", { name: "Page 3" })).toHaveAttribute("href", "/items?page=3")
      expect(screen.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page")
      expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute("href", "/items?page=1")
      expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute("href", "/items?page=3")
    })

    it("renders the unavailable neighbour as a disabled button", () => {
      render(<Pagination page={1} pageCount={2} getPageHref={href} />)
      expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled()
      expect(screen.queryByRole("link", { name: "Previous" })).toBeNull()
    })

    it("sends Previous back to the last real page when the page is past the end", () => {
      render(<Pagination page={5} pageCount={2} getPageHref={href} />)
      expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute("href", "/items?page=2")
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
      expect(screen.queryByRole("link", { current: "page" })).toBeNull()
    })
  })
})
