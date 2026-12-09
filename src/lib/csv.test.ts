import { describe, expect, it } from "vitest"

import { toCsv } from "./csv"

describe("toCsv", () => {
  it("joins rows with CRLF after a UTF-8 mark", () => {
    expect(toCsv([["Name", "Count"], ["Ada", 2]])).toBe("﻿Name,Count\r\nAda,2\r\n")
  })

  it("quotes commas, quotes and line breaks, and leaves null empty", () => {
    expect(toCsv([['Say "hi", ok', null, "a\nb"]])).toBe('﻿"Say ""hi"", ok",,"a\nb"\r\n')
  })

  it("makes a typed cell that starts like a formula plain text, but not a number", () => {
    expect(toCsv([["=SUM(A1)", "@x", -5]])).toBe("﻿'=SUM(A1),'@x,-5\r\n")
  })
})
