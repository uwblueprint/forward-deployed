import { createCn } from "cn/config"

/**
 * Joins class names and resolves Tailwind conflicts (the later class wins).
 *
 * The project's type tokens (`text-body-sm`, `text-header-lg`, ... - see the
 * `--text-*` entries in globals.css) are declared as font sizes here. Without
 * that they read as colours, and one next to a real text colour
 * (`text-body-sm text-destructive`) was silently dropped.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "header-lg",
            "header-md",
            "header-sm",
            "body-lg",
            "body-md",
            "body-sm",
            "caption-lg",
            "caption-md",
            "caption-sm",
            "button",
            "button-sm",
            "code",
          ],
        },
      ],
    },
  },
})

/** A copy of `items` with the one at `index` moved `offset` places (a row's up and down buttons). */
export function moveItem<T>(items: T[], index: number, offset: number): T[] {
  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(index + offset, 0, moved)
  return next
}
