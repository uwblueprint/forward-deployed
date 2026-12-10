import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DataTable, type DataTableApi, type DataTableColumnDef } from "./DataTable"

type SampleRow = { id: string; name: string; count: number }

const rows: SampleRow[] = [
  { id: "1", name: "Charlie", count: 2 },
  { id: "2", name: "alice", count: 10 },
  { id: "3", name: "Bob", count: 1 },
]

const columns: DataTableColumnDef<SampleRow>[] = [
  { accessorKey: "id", header: "ID", enableSorting: false },
  { accessorKey: "name", header: "Name" },
  { accessorKey: "count", header: "Count" },
]

// Text of a given column for each body row, in rendered order.
function columnValues(index: number) {
  const [, ...bodyRows] = screen.getAllByRole("row")
  return bodyRows.map((r) => within(r).getAllByRole("cell")[index].textContent)
}

describe("DataTable", () => {
  it("renders headers and caller-supplied rows in original order", () => {
    render(<DataTable data={rows} columns={columns} />)
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "ID",
      "Name",
      "Count",
    ])
    expect(columnValues(1)).toEqual(["Charlie", "alice", "Bob"])
  })

  it("sorts strings ascending then descending", async () => {
    const user = userEvent.setup()
    render(<DataTable data={rows} columns={columns} />)
    const header = screen.getByRole("button", { name: "Name" })

    await user.click(header)
    expect(columnValues(1)).toEqual(["alice", "Bob", "Charlie"])
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute(
      "aria-sort",
      "ascending"
    )

    await user.click(header)
    expect(columnValues(1)).toEqual(["Charlie", "Bob", "alice"])
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute(
      "aria-sort",
      "descending"
    )
  })

  it("sorts numbers numerically (10 after 2), both directions", async () => {
    const user = userEvent.setup()
    render(<DataTable data={rows} columns={columns} />)
    const header = screen.getByRole("button", { name: "Count" })

    // TanStack sorts numeric columns descending first by default.
    await user.click(header)
    expect(columnValues(2)).toEqual(["10", "2", "1"])
    await user.click(header)
    expect(columnValues(2)).toEqual(["1", "2", "10"])
  })

  it("does not make non-sortable columns clickable", () => {
    render(<DataTable data={rows} columns={columns} />)
    expect(screen.queryByRole("button", { name: "ID" })).toBeNull()
  })

  it("shows an empty-state row spanning every column when there is no data", () => {
    render(<DataTable data={[]} columns={columns} />)
    const cell = screen.getByRole("cell", { name: "No records found" })
    expect(cell).toHaveAttribute("colspan", String(columns.length))
    expect(screen.getAllByRole("row")).toHaveLength(2) // header + empty-state row
  })

  it("does not render hidden columns in the header or body", () => {
    render(<DataTable data={rows} columns={columns} initialColumnVisibility={{ id: false }} />)
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Name",
      "Count",
    ])
    expect(columnValues(0)).toEqual(["Charlie", "alice", "Bob"])
    for (const r of screen.getAllByRole("row").slice(1)) {
      expect(within(r).getAllByRole("cell")).toHaveLength(2)
    }
  })

  it("spans only visible columns in the empty state", () => {
    render(<DataTable data={[]} columns={columns} initialColumnVisibility={{ id: false }} />)
    const cell = screen.getByRole("cell", { name: "No records found" })
    expect(cell).toHaveAttribute("colspan", "2")
  })

  describe("search", () => {
    it("filters rows by any searchable column, case-insensitively", async () => {
      const user = userEvent.setup()
      render(<DataTable data={rows} columns={columns} />)

      await user.type(screen.getByRole("searchbox", { name: "Search" }), "ALI")
      expect(columnValues(1)).toEqual(["alice"])

      await user.clear(screen.getByRole("searchbox"))
      expect(columnValues(1)).toEqual(["Charlie", "alice", "Bob"])
    })

    it("matches numeric columns too", async () => {
      const user = userEvent.setup()
      render(<DataTable data={rows} columns={columns} />)
      await user.type(screen.getByRole("searchbox"), "10")
      expect(columnValues(1)).toEqual(["alice"])
    })

    it("shows the empty state when nothing matches", async () => {
      const user = userEvent.setup()
      render(<DataTable data={rows} columns={columns} />)
      await user.type(screen.getByRole("searchbox"), "zzz")
      expect(screen.getByRole("cell", { name: "No records found" })).toBeInTheDocument()
      expect(screen.getByText("Page 1 of 1")).toBeInTheDocument()
    })

    it("can be hidden", () => {
      render(<DataTable data={rows} columns={columns} searchable={false} />)
      expect(screen.queryByRole("searchbox")).toBeNull()
    })
  })

  describe("pagination", () => {
    const many: SampleRow[] = Array.from({ length: 25 }, (_, i) => ({
      id: String(i + 1),
      name: `Person ${String(i + 1).padStart(2, "0")}`,
      count: i,
    }))

    it("shows one page at a time and never leaves valid bounds", async () => {
      const user = userEvent.setup()
      render(<DataTable data={many} columns={columns} pageSize={10} />)
      const prev = screen.getByRole("button", { name: "Previous" })
      const next = screen.getByRole("button", { name: "Next" })

      expect(screen.getByText("Page 1 of 3")).toBeInTheDocument()
      expect(columnValues(0)).toHaveLength(10)
      expect(prev).toBeDisabled()

      await user.click(next)
      expect(screen.getByText("Page 2 of 3")).toBeInTheDocument()
      expect(columnValues(0)[0]).toBe("11")

      await user.click(next)
      expect(screen.getByText("Page 3 of 3")).toBeInTheDocument()
      expect(columnValues(0)).toEqual(["21", "22", "23", "24", "25"])
      expect(next).toBeDisabled()

      await user.click(prev)
      expect(screen.getByText("Page 2 of 3")).toBeInTheDocument()
    })

    it("returns to page 1 when a search narrows the results", async () => {
      const user = userEvent.setup()
      render(<DataTable data={many} columns={columns} pageSize={10} />)

      await user.click(screen.getByRole("button", { name: "Next" }))
      await user.click(screen.getByRole("button", { name: "Next" }))
      await user.type(screen.getByRole("searchbox"), "Person 0")

      // Person 01-09 → one page.
      expect(screen.getByText("Page 1 of 1")).toBeInTheDocument()
      expect(columnValues(0)).toHaveLength(9)
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
    })

    it("paginates the sorted order, not the original order", async () => {
      const user = userEvent.setup()
      render(<DataTable data={many} columns={columns} pageSize={10} />)
      await user.click(screen.getByRole("button", { name: "Name" })) // asc
      await user.click(screen.getByRole("button", { name: "Name" })) // desc
      expect(columnValues(1)[0]).toBe("Person 25")
    })

    it("jumps straight to a page number and marks it as the current page", async () => {
      const user = userEvent.setup()
      render(<DataTable data={many} columns={columns} pageSize={10} />)
      expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page")

      await user.click(screen.getByRole("button", { name: "Page 3" }))
      expect(screen.getByText("Page 3 of 3")).toBeInTheDocument()
      expect(columnValues(0)).toEqual(["21", "22", "23", "24", "25"])
      expect(screen.getByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page")
      expect(screen.getByRole("button", { name: "Page 1" })).not.toHaveAttribute("aria-current")
    })

    it("puts the count and pagination below the table, not inside it", () => {
      render(<DataTable data={many} columns={columns} pageSize={10} itemNoun="people" />)
      const table = screen.getByRole("table")
      const nav = screen.getByRole("navigation", { name: "Pagination" })
      expect(table).not.toContainElement(nav)
      expect(screen.getByText("Showing 10 of 25 people")).toBeInTheDocument()
    })

    it("disables both controls with an empty data set", () => {
      render(<DataTable data={[]} columns={columns} />)
      expect(screen.getByText("Page 1 of 1")).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled()
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
    })
  })

  describe("loading", () => {
    it("renders skeleton rows instead of data or the empty state", () => {
      render(<DataTable data={[]} columns={columns} isLoading pageSize={4} />)
      const skeletons = screen.getAllByTestId("data-table-skeleton-row")
      expect(skeletons).toHaveLength(4)
      expect(within(skeletons[0]).getAllByRole("cell")).toHaveLength(columns.length)
      expect(screen.queryByText("No records found")).toBeNull()
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
    })

    it("hides real rows while loading", () => {
      render(<DataTable data={rows} columns={columns} isLoading />)
      expect(screen.queryByText("Charlie")).toBeNull()
    })
  })

  describe("row selection", () => {
    const selection = {
      getRowId: (row: SampleRow) => row.id,
      getRowLabel: (row: SampleRow) => row.name,
    }
    const selectAllName = "Select all rows on this page"

    it("is off unless asked for", () => {
      render(<DataTable data={rows} columns={columns} />)
      expect(screen.queryByRole("checkbox")).toBeNull()
      expect(screen.getByText("Showing 3 of 3 records")).toBeInTheDocument()
    })

    it("adds a labelled checkbox to every row and a select-all to the header", () => {
      render(<DataTable data={rows} columns={columns} rowSelection={selection} />)
      expect(screen.getByRole("checkbox", { name: selectAllName })).not.toBeChecked()
      for (const name of ["Charlie", "alice", "Bob"]) {
        expect(screen.getByRole("checkbox", { name: `Select ${name}` })).not.toBeChecked()
      }
      expect(screen.getByText("0 of 3 row(s) selected.")).toBeInTheDocument()
      // The data columns keep their headers and cells.
      expect(screen.getByRole("columnheader", { name: "Name" })).toBeInTheDocument()
      expect(columnValues(2)).toEqual(["Charlie", "alice", "Bob"])
    })

    it("counts selected rows and swaps the header for the bulk-actions bar", async () => {
      const user = userEvent.setup()
      render(
        <DataTable
          data={rows}
          columns={columns}
          rowSelection={{ ...selection, bulkActions: () => <button type="button">Accept</button> }}
        />
      )

      await user.click(screen.getByRole("checkbox", { name: "Select alice" }))
      expect(screen.getByRole("checkbox", { name: "Select alice" })).toBeChecked()
      expect(screen.getByText("1 of 3 row(s) selected.")).toBeInTheDocument()
      expect(screen.getByText("1 selected")).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Name" })).toBeNull()
      expect(screen.getByRole("checkbox", { name: selectAllName })).toBePartiallyChecked()

      await user.click(screen.getByRole("checkbox", { name: "Select alice" }))
      expect(screen.getByText("0 of 3 row(s) selected.")).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Accept" })).toBeNull()
      expect(screen.getByRole("button", { name: "Name" })).toBeInTheDocument()
    })

    it("selects and clears the whole page from the header, keeping focus on it", async () => {
      const user = userEvent.setup()
      render(<DataTable data={rows} columns={columns} rowSelection={selection} />)

      await user.click(screen.getByRole("checkbox", { name: selectAllName }))
      const selectAll = screen.getByRole("checkbox", { name: selectAllName })
      expect(selectAll).toBeChecked()
      expect(selectAll).toHaveFocus()
      expect(screen.getByText("3 of 3 row(s) selected.")).toBeInTheDocument()
      for (const checkbox of screen.getAllByRole("checkbox")) expect(checkbox).toBeChecked()

      await user.keyboard(" ")
      expect(screen.getByText("0 of 3 row(s) selected.")).toBeInTheDocument()
      expect(selectAll).not.toBeChecked()
    })

    it("only selects rows on the current page", async () => {
      const user = userEvent.setup()
      const many = Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1), name: `P${i + 1}`, count: i }))
      render(<DataTable data={many} columns={columns} pageSize={10} rowSelection={selection} />)

      await user.click(screen.getByRole("checkbox", { name: selectAllName }))
      expect(screen.getByText("10 of 12 row(s) selected.")).toBeInTheDocument()

      await user.click(screen.getByRole("button", { name: "Next" }))
      expect(screen.getByRole("checkbox", { name: "Select P11" })).not.toBeChecked()
      expect(screen.getByRole("checkbox", { name: selectAllName })).not.toBeChecked()
    })

    it("passes the selected rows to the bulk actions and lets them clear the selection", async () => {
      const user = userEvent.setup()
      const onAccept = vi.fn()
      render(
        <DataTable
          data={rows}
          columns={columns}
          rowSelection={{
            ...selection,
            bulkActions: (selected, clear) => (
              <button
                type="button"
                onClick={() => {
                  onAccept(selected)
                  clear()
                }}
              >
                Accept
              </button>
            ),
          }}
        />
      )

      await user.click(screen.getByRole("checkbox", { name: "Select Charlie" }))
      await user.click(screen.getByRole("checkbox", { name: "Select Bob" }))
      await user.click(screen.getByRole("button", { name: "Accept" }))

      expect(onAccept).toHaveBeenCalledWith([rows[0], rows[2]])
      expect(screen.getByText("0 of 3 row(s) selected.")).toBeInTheDocument()
      expect(screen.getByRole("checkbox", { name: "Select Charlie" })).not.toBeChecked()
    })

    it("keeps the selection with its row id when the data is reordered", async () => {
      const user = userEvent.setup()
      const { rerender } = render(<DataTable data={rows} columns={columns} rowSelection={selection} />)

      await user.click(screen.getByRole("checkbox", { name: "Select Bob" }))
      rerender(<DataTable data={[...rows].reverse()} columns={columns} rowSelection={selection} />)

      expect(columnValues(2)).toEqual(["Bob", "alice", "Charlie"])
      expect(screen.getByRole("checkbox", { name: "Select Bob" })).toBeChecked()
      expect(screen.getByRole("checkbox", { name: "Select Charlie" })).not.toBeChecked()
    })

    it("leaves rows hidden by the search out of the count and the bulk actions", async () => {
      const user = userEvent.setup()
      const bulkActions = vi.fn(() => null)
      render(<DataTable data={rows} columns={columns} rowSelection={{ ...selection, bulkActions }} />)

      await user.click(screen.getByRole("checkbox", { name: "Select Charlie" }))
      await user.click(screen.getByRole("checkbox", { name: "Select Bob" }))
      await user.type(screen.getByRole("searchbox"), "bob")

      expect(screen.getByText("1 of 1 row(s) selected.")).toBeInTheDocument()
      expect(bulkActions).toHaveBeenLastCalledWith([rows[2]], expect.any(Function))
    })

    it("adds a cell for the checkbox column to skeleton and empty rows", () => {
      const { rerender } = render(<DataTable data={[]} columns={columns} rowSelection={selection} isLoading />)
      const [skeleton] = screen.getAllByTestId("data-table-skeleton-row")
      expect(within(skeleton).getAllByRole("cell")).toHaveLength(columns.length + 1)

      rerender(<DataTable data={[]} columns={columns} rowSelection={selection} />)
      expect(screen.getByRole("cell", { name: "No records found" })).toHaveAttribute(
        "colspan",
        String(columns.length + 1)
      )
      expect(screen.getByRole("checkbox", { name: selectAllName })).toHaveAttribute("aria-disabled", "true")
    })
  })

  describe("caller extras", () => {
    it("puts filters beside the search box", () => {
      render(<DataTable data={rows} columns={columns} filters={<button type="button">Filters</button>} />)
      expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument()
    })

    it("opens a row when it is clicked, but not when its own controls are", async () => {
      const user = userEvent.setup()
      const onRowClick = vi.fn()
      render(
        <DataTable
          data={rows}
          columns={columns}
          onRowClick={onRowClick}
          rowSelection={{ getRowId: (row) => row.id, getRowLabel: (row) => row.name }}
        />
      )

      await user.click(screen.getByRole("cell", { name: "Bob" }))
      expect(onRowClick).toHaveBeenCalledWith(rows[2])

      await user.click(screen.getByRole("checkbox", { name: "Select Bob" }))
      expect(onRowClick).toHaveBeenCalledTimes(1)
    })

    it("can refuse to select some rows, and select-all skips them", async () => {
      const user = userEvent.setup()
      render(
        <DataTable
          data={rows}
          columns={columns}
          rowSelection={{
            getRowId: (row) => row.id,
            getRowLabel: (row) => row.name,
            canSelectRow: (row) => row.name !== "Bob",
          }}
        />
      )
      expect(screen.getByRole("checkbox", { name: "Select Bob" })).toHaveAttribute("aria-disabled", "true")

      await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }))
      expect(screen.getByText("2 selected")).toBeInTheDocument()
      expect(screen.getByRole("checkbox", { name: "Select Bob" })).not.toBeChecked()
    })

    it("offers a rows-per-page choice", async () => {
      const user = userEvent.setup()
      const many = Array.from({ length: 15 }, (_, i) => ({ id: String(i), name: `Row ${i}`, count: i }))
      render(<DataTable data={many} columns={columns} pageSizeOptions={[10, 20]} />)
      expect(screen.getAllByRole("row")).toHaveLength(11)

      await user.click(screen.getByRole("combobox", { name: "Rows per page" }))
      await user.click(await screen.findByRole("option", { name: "20" }))
      expect(screen.getAllByRole("row")).toHaveLength(16)
      expect(screen.getByText("Page 1 of 1")).toBeInTheDocument()
    })

    it("hands the shown rows, across pages and in order, to the caller", async () => {
      const user = userEvent.setup()
      const api = { current: null as DataTableApi<SampleRow> | null }
      render(<DataTable data={rows} columns={columns} pageSize={2} apiRef={api} />)

      await user.click(screen.getByRole("button", { name: "Name" }))
      expect(api.current?.getShownRows().map((row) => row.name)).toEqual(["alice", "Bob", "Charlie"])

      await user.type(screen.getByRole("searchbox"), "b")
      expect(api.current?.getShownRows().map((row) => row.name)).toEqual(["Bob"])
    })
  })

  it("works with an unrelated row type without changes", async () => {
    type Event = { title: string; date: string }
    const events: Event[] = [
      { title: "Food drive", date: "2026-12-01" },
      { title: "Cleanup", date: "2026-11-15" },
    ]
    const eventColumns: DataTableColumnDef<Event>[] = [
      { accessorKey: "title", header: "Title" },
      { accessorKey: "date", header: "Date" },
    ]
    const user = userEvent.setup()
    render(<DataTable data={events} columns={eventColumns} />)

    await user.click(screen.getByRole("button", { name: "Date" }))
    expect(columnValues(0)).toEqual(["Cleanup", "Food drive"])
  })
})
