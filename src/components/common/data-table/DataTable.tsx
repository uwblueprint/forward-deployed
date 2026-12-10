"use client"

import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnVisibilityState,
  type RowData,
  type SortingState,
} from "@tanstack/react-table"
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react"
import { useId, useImperativeHandle } from "react"

import { Pagination } from "@/components/common/pagination"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SearchField } from "@/components/common/forms"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

// Module scope so the feature set (and row models) stay stable across renders.
export const dataTableFeatures = tableFeatures({
  // Provides `columnVisibility` state, `row.getVisibleCells()` and `table.getVisibleLeafColumns()`.
  columnVisibilityFeature,
  // The filtered row model is owned by column filtering; global search runs through it.
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  // Inert unless a caller passes `rowSelection`.
  rowSelectionFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
})

// Callers type their columns with this; `any` value type is TanStack's pattern for mixed columns.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DataTableColumnDef<TData extends RowData> = ColumnDef<typeof dataTableFeatures, TData, any>

export type DataTableRowSelection<TData extends RowData> = {
  // A stable id (not the row index), so the selection survives sorting, paging and new data.
  getRowId: (row: TData) => string
  // Names the row for its checkbox: "Select <label>".
  getRowLabel: (row: TData) => string
  // Shown on the right of the selection header while rows are selected, e.g. Accept and
  // Reject buttons. Gets the selected rows that match the search, and a way to clear them.
  bulkActions?: (selectedRows: TData[], clearSelection: () => void) => React.ReactNode
  // Rows that can't be ticked get a disabled checkbox, and select-all skips them.
  canSelectRow?: (row: TData) => boolean
}

// Read through `apiRef`, e.g. by an export button outside the table.
export type DataTableApi<TData extends RowData> = {
  // Every row that matches the search, in the order shown, across all pages.
  getShownRows: () => TData[]
  // The selected rows that match the search.
  getSelectedRows: () => TData[]
}

const NO_SORTING: SortingState = []
const ALL_VISIBLE: ColumnVisibilityState = {}

type DataTableProps<TData extends RowData> = {
  data: TData[]
  columns: DataTableColumnDef<TData>[]
  initialSorting?: SortingState
  // Column id -> false to hide it; omitted columns stay visible.
  initialColumnVisibility?: ColumnVisibilityState
  // Rows still being fetched: renders one page of skeleton rows instead of data.
  isLoading?: boolean
  // Read at mount, like the other initial* props.
  pageSize?: number
  // Set false to hide the search box (e.g. a short fixed list).
  searchable?: boolean
  searchPlaceholder?: string
  // Shown on the right of the search row, e.g. an export button.
  toolbar?: React.ReactNode
  // Plural noun for the count under the table: "Showing 10 of 42 volunteers".
  itemNoun?: string
  // Opt in to a checkbox column, select-all and a bulk-actions header. The count under
  // the table then reads "N of M row(s) selected." instead of "Showing …".
  rowSelection?: DataTableRowSelection<TData>
  // Shown right after the search box, e.g. a Filters menu.
  filters?: React.ReactNode
  // Makes the whole row a click target (e.g. to open a flyout). Clicks on a link, button or
  // checkbox inside the row keep their own behaviour, so give each row one of those too:
  // the row itself is not focusable.
  onRowClick?: (row: TData) => void
  // Offers a "Rows per page" select with these sizes; `pageSize` should be one of them.
  pageSizeOptions?: number[]
  apiRef?: React.Ref<DataTableApi<TData>>
}

// Figma "Data table / Row" selection cell: 48px wide, checkbox centred.
const SELECT_CELL = "w-12 px-0"

// A click on one of these inside a row belongs to it, not to the row.
const OWN_CLICK_TARGETS = "a, button, input, select, textarea, label, [role=checkbox], [data-row-select]"

export function DataTable<TData extends RowData>({
  data,
  columns,
  initialSorting = NO_SORTING,
  initialColumnVisibility = ALL_VISIBLE,
  isLoading = false,
  pageSize = 10,
  searchable = true,
  searchPlaceholder = "Search",
  toolbar,
  itemNoun = "records",
  rowSelection: selection,
  filters,
  onRowClick,
  pageSizeOptions,
  apiRef,
}: DataTableProps<TData>) {
  const pageSizeId = useId()
  const getRowId = selection?.getRowId
  const canSelectRow = selection?.canSelectRow
  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    initialState: {
      sorting: initialSorting,
      columnVisibility: initialColumnVisibility,
      globalFilter: "",
      pagination: { pageIndex: 0, pageSize },
      rowSelection: {},
    },
    // Click cycles asc -> desc only; no "unsorted" third state.
    enableSortingRemoval: false,
    enableRowSelection: canSelectRow ? (row) => canSelectRow(row.original) : Boolean(selection),
    ...(getRowId && { getRowId: (row: TData) => getRowId(row) }),
  })

  const rows = table.getRowModel().rows
  const headerGroups = table.getHeaderGroups()
  // Visible leaf columns, not `columns.length`, so grouped headers still span the full width.
  const dataColSpan = table.getVisibleLeafColumns().length
  const colSpan = dataColSpan + (selection ? 1 : 0)
  const { pageIndex, pageSize: currentPageSize } = table.state.pagination
  // Zero matches still reads "Page 1 of 1" rather than "Page 1 of 0".
  const pageCount = Math.max(1, table.getPageCount())
  const pageNumber = Math.min(pageIndex + 1, pageCount)
  // After search, before paging.
  const matchCount = table.getPrePaginatedRowModel().rows.length
  // Only rows that match the search count, so bulk actions never touch hidden rows.
  const selectedRows = selection ? table.getFilteredSelectedRowModel().rows : []
  const selecting = selection !== undefined && selectedRows.length > 0 && !isLoading

  useImperativeHandle(apiRef, () => ({
    getShownRows: () => table.getPrePaginatedRowModel().rows.map((row) => row.original),
    getSelectedRows: () => table.getFilteredSelectedRowModel().rows.map((row) => row.original),
  }))

  const allPageSelected = table.getIsAllPageRowsSelected()
  const selectAll = selection && (
    <div className="flex items-center justify-center">
      <Checkbox
        aria-label="Select all rows on this page"
        checked={allPageSelected}
        indeterminate={!allPageSelected && table.getIsSomePageRowsSelected()}
        disabled={isLoading || rows.length === 0}
        onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked)}
      />
    </div>
  )

  let countText: string
  if (isLoading) countText = "Loading…"
  else if (selection) countText = `${selectedRows.length} of ${matchCount} row(s) selected.`
  else countText = `Showing ${rows.length} of ${matchCount} ${itemNoun}`

  return (
    <div className="flex flex-col gap-4">
      {(searchable || toolbar || filters) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* A 15rem basis wraps the toolbar below on narrow screens instead of crushing the search box. */}
          <div className="flex min-w-0 flex-[1_1_15rem] flex-wrap items-center gap-2">
            {searchable && (
              <SearchField
                className="max-w-96"
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                value={table.state.globalFilter ?? ""}
                onValueChange={(value) => table.setGlobalFilter(value)}
              />
            )}
            {filters}
          </div>
          {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
        </div>
      )}
      {/* Figma "Data table": the header band and rows sit in one 12px-radius surface;
          the count and pagination sit below it, outside the border. */}
      <div className="overflow-hidden rounded-2xl border bg-background">
        <Table>
          <TableHeader>
            {headerGroups.map((headerGroup, groupIndex) => {
              const last = groupIndex === headerGroups.length - 1
              // While rows are selected, Figma swaps the header for a bulk-actions bar.
              if (selecting && !last) return null

              return (
                <TableRow key={headerGroup.id}>
                  {/* Same element in both modes, so the select-all checkbox keeps focus. */}
                  {selection && <TableHead className={SELECT_CELL}>{last && selectAll}</TableHead>}
                  {selecting ? (
                    <td colSpan={dataColSpan} className="h-10 py-2 pr-4 align-middle">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-caption-sm text-muted-foreground tabular-nums">
                          {selectedRows.length} selected
                        </span>
                        {selection.bulkActions && (
                          <div className="flex flex-wrap items-center gap-2">
                            {selection.bulkActions(
                              selectedRows.map((row) => row.original),
                              () => table.resetRowSelection(true)
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  ) : (
                    headerGroup.headers.map((header) => {
                      const sorted = header.column.getIsSorted()
                      const label = header.isPlaceholder ? null : <table.FlexRender header={header} />

                      return (
                        <TableHead
                          key={header.id}
                          aria-sort={
                            sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined
                          }
                        >
                          {header.column.getCanSort() ? (
                            // Figma "Email sort": label then a 16px arrow, 8px apart.
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="-mx-1 inline-flex items-center gap-2 rounded-lg px-1 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                            >
                              {label}
                              {sorted === "asc" ? (
                                <ArrowUpIcon aria-hidden="true" className="size-4" />
                              ) : sorted === "desc" ? (
                                <ArrowDownIcon aria-hidden="true" className="size-4" />
                              ) : (
                                <ArrowUpDownIcon aria-hidden="true" className="size-4" />
                              )}
                            </button>
                          ) : (
                            label
                          )}
                        </TableHead>
                      )
                    })
                  )}
                </TableRow>
              )
            })}
          </TableHeader>
          <TableBody aria-busy={isLoading || undefined}>
            {isLoading ? (
              Array.from({ length: currentPageSize }, (_, i) => (
                <TableRow key={i} data-testid="data-table-skeleton-row">
                  {selection && <TableCell className={SELECT_CELL} />}
                  {table.getVisibleLeafColumns().map((column) => (
                    <TableCell key={column.id}>
                      <Skeleton className="h-4 w-full max-w-32" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                {/* Fixed text for now; an `emptyMessage` prop could let each page say e.g.
                    "No volunteers yet." once a page needs it. */}
                <TableCell colSpan={colSpan} className="h-36 text-center font-medium">
                  No records found
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const selected = Boolean(selection) && row.getIsSelected()
                return (
                  <TableRow
                    key={row.id}
                    data-state={selected ? "selected" : undefined}
                    className={onRowClick ? "cursor-pointer" : undefined}
                    onClick={
                      onRowClick &&
                      ((event) => {
                        if ((event.target as Element).closest(OWN_CLICK_TARGETS)) return
                        onRowClick(row.original)
                      })
                    }
                  >
                    {selection && (
                      <TableCell className={SELECT_CELL} data-row-select="">
                        <div className="flex items-center justify-center">
                          <Checkbox
                            aria-label={`Select ${selection.getRowLabel(row.original)}`}
                            checked={selected}
                            disabled={!row.getCanSelect()}
                            onCheckedChange={(checked) => row.toggleSelected(checked)}
                          />
                        </div>
                      </TableCell>
                    )}
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p
          aria-live={selection ? "polite" : undefined}
          className="text-body-sm text-muted-foreground tabular-nums"
        >
          {countText}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {pageSizeOptions && pageSizeOptions.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor={pageSizeId} className="text-body-sm text-muted-foreground">
                Rows per page
              </label>
              <Select
                items={pageSizeOptions.map((size) => ({ value: size, label: String(size) }))}
                value={currentPageSize}
                disabled={isLoading}
                onValueChange={(value) => {
                  if (typeof value === "number") table.setPageSize(value)
                }}
              >
                <SelectTrigger id={pageSizeId} className="min-w-16">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pageSizeOptions.map((size) => (
                    <SelectItem key={size} value={size}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <span aria-live="polite" className="text-body-sm font-medium text-foreground tabular-nums">
            Page {pageNumber} of {pageCount}
          </span>
          <Pagination
            page={pageNumber}
            pageCount={pageCount}
            disabled={isLoading}
            onPageChange={(page) => table.setPageIndex(page - 1)}
          />
        </div>
      </div>
    </div>
  )
}
