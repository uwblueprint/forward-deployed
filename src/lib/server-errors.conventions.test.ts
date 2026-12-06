import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Server functions must not send a database error's own text to the browser;
// they go through backendError(), which logs it and returns a generic one.
// This scans the feature and adapter code so a new raw message can't slip in.

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

// `{ type: "backend", message: something.message }` in any spacing.
const RAW_BACKEND_MESSAGE = /type:\s*"backend",\s*message:\s*[^"'`\s][^,}\n]*\.message\b/

describe("backend errors", () => {
  it("never return a caught error's own message", () => {
    const offenders = [...sourceFiles("src/features"), ...sourceFiles("src/lib/adapters")]
      // Auth keeps Supabase's message server-side and maps it to friendly copy in authErrorMessage.
      .filter((path) => !path.includes(join("features", "auth")))
      .filter((path) => RAW_BACKEND_MESSAGE.test(readFileSync(path, "utf8")))

    expect(offenders, "use backendError() from @/lib/server-errors").toEqual([])
  })
})
