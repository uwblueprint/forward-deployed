"use client"

import { ChevronDownIcon } from "lucide-react"

import { CountBadge } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export type RosterFilterOption<T extends string> = { value: T; label: string }

export type RosterFiltersProps<T extends string> = {
  /** Names the group in the menu, e.g. "Status". */
  label: string
  options: RosterFilterOption<T>[]
  selected: T[]
  onChange: (selected: T[]) => void
}

/**
 * The "Filters" button beside the roster search (Figma manage-event frames;
 * the menu itself isn't drawn). Each option is a checkbox; while some are
 * off, a badge shows how many are on, so a narrowed list is never a surprise.
 */
export function RosterFilters<T extends string>({ label, options, selected, onChange }: RosterFiltersProps<T>) {
  const hidden = options.length - selected.length

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button type="button" variant="outline" />}
        aria-label={hidden > 0 ? `Filters, ${selected.length} of ${options.length} ${label.toLowerCase()} shown` : "Filters"}
      >
        Filters
        {hidden > 0 && <CountBadge count={selected.length} />}
        <ChevronDownIcon aria-hidden data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{label}</DropdownMenuLabel>
          {options.map((option) => (
            <DropdownMenuCheckboxItem
              key={option.value}
              checked={selected.includes(option.value)}
              onCheckedChange={(checked) =>
                onChange(
                  checked
                    ? options.map((o) => o.value).filter((value) => value === option.value || selected.includes(value))
                    : selected.filter((value) => value !== option.value)
                )
              }
            >
              {option.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
