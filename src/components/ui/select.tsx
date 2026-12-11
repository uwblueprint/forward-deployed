"use client"

import { Select as SelectPrimitive } from "@base-ui/react/select"
import { cva } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { ChevronDownIcon, CheckIcon, ChevronUpIcon } from "lucide-react"

import { FIELD_SIZES, MENU_SURFACE } from "./shared-classes"

const Select = SelectPrimitive.Root

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("scroll-my-1", className)}
      {...props}
    />
  )
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("flex flex-1 text-left", className)}
      {...props}
    />
  )
}

// The Figma select trigger was never themed (stock slate border, white fill, radius 6),
// so it follows the themed "field" instead: same sizes, border, fill, radius and states
// as Input. The chevron sits 10px after the value.
const selectTriggerVariants = cva(
  "group/select-trigger flex w-fit items-center justify-between gap-2.5 rounded-lg border border-input bg-background whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed data-disabled:cursor-not-allowed disabled:border-disabled data-disabled:border-disabled disabled:bg-disabled data-disabled:bg-disabled disabled:text-disabled-foreground data-disabled:text-disabled-foreground aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger data-placeholder:text-tertiary-foreground data-disabled:data-placeholder:text-disabled-foreground *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      size: FIELD_SIZES,
    },
    defaultVariants: {
      size: "default",
    },
  }
)

function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: "lg" | "default" | "sm"
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(selectTriggerVariants({ size }), className)}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon
        render={
          <ChevronDownIcon className="pointer-events-none size-4 text-muted-foreground group-data-disabled/select-trigger:text-disabled-foreground" />
        }
      />
    </SelectPrimitive.Trigger>
  )
}

const SCROLL_ARROW =
  "z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4"

// Figma "select options" / context menu: radius 6, 1px border, `elevated` shadow, 5px
// padding, opening 6px below the trigger (not over it).
function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  alignOffset = 0,
  alignItemWithTrigger = false,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  >) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        className="isolate z-50"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          data-align-trigger={alignItemWithTrigger}
          className={cn(
            "relative isolate w-(--anchor-width) min-w-36 data-[align-trigger=true]:animate-none",
            MENU_SURFACE,
            className
          )}
          {...props}
        >
          <SelectPrimitive.ScrollUpArrow data-slot="select-scroll-up-button" className={cn("top-0", SCROLL_ARROW)}>
            <ChevronUpIcon aria-hidden />
          </SelectPrimitive.ScrollUpArrow>
          <SelectPrimitive.List className="p-[5px]">{children}</SelectPrimitive.List>
          <SelectPrimitive.ScrollDownArrow data-slot="select-scroll-down-button" className={cn("bottom-0", SCROLL_ARROW)}>
            <ChevronDownIcon aria-hidden />
          </SelectPrimitive.ScrollDownArrow>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

// Figma group title: 16/24 medium, text/primary, indented to line up with the labels.
function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn(
        "py-1.5 pr-2 pl-8 text-body-md font-medium text-foreground",
        className
      )}
      {...props}
    />
  )
}

// Figma option row: 36px (py 6, px 8), 16/24, radius 6, hover bg/hover; the check for
// the chosen option sits on the left and every label is indented past it. The chosen
// option also gets the design system's "selected" pairing (bg/selected, brand text).
function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-body-md text-foreground outline-hidden select-none data-[selected]:text-info data-[selected]:not-data-highlighted:bg-selected data-highlighted:bg-accent data-disabled:pointer-events-none data-disabled:text-disabled-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex flex-1 shrink-0 gap-2 whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute left-2 flex size-4 items-center justify-center" />
        }
      >
        <CheckIcon aria-hidden className="pointer-events-none" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

export { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue }
