// Class strings shared by several primitives. Not exported from the barrel.

/** Fades and zooms in on open and out on close (dialogs, popovers, menus). */
export const POPUP_ZOOM =
  "data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"

/** An anchored popup also slides in from the side its trigger is on. */
export const POPUP_SLIDE =
  "data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2"

/** Figma context menu, also the select options list: radius 6, 1px border/subtle, `elevated` shadow. */
export const MENU_SURFACE = `z-50 max-h-(--available-height) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-sm border border-border bg-popover text-popover-foreground shadow-elevated duration-100 ${POPUP_SLIDE} ${POPUP_ZOOM}`

// Figma "field": 1px subtle border, 2px blue when focused, 2px red when invalid (the
// second pixel is a ring, so the box does not shift), grey when disabled. Textarea
// draws the same box.
export const FIELD =
  "w-full rounded-lg border border-input bg-background transition-colors outline-none placeholder:text-tertiary-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:border-disabled disabled:bg-disabled disabled:text-disabled-foreground disabled:placeholder:text-disabled-foreground aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger"

// Field sizes, also the select trigger's: Large 40 (16/24 text), Medium 32 and Small 28 (14/24 text).
export const FIELD_SIZES = {
  lg: "h-10 px-3 py-2 text-body-md",
  default: "h-8 px-3 py-1 text-body-sm",
  sm: "h-7 px-2 py-0.5 text-body-sm",
}
