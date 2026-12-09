// A spreadsheet runs a cell that starts with one of these as a formula. Titles,
// names and locations are typed by people, so such a cell is made plain text.
const FORMULA_START = /^[=+\-@\t\r]/

export type CsvValue = string | number | null

function cell(value: CsvValue): string {
  if (value == null) return ""
  let text = String(value)
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** Rows as the text of a CSV file that Excel opens correctly. The first row is the header. */
export function toCsv(rows: CsvValue[][]): string {
  // The leading mark tells Excel the file is UTF-8; without it accented names come out garbled.
  return "﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
}
