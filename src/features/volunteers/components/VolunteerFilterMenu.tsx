"use client"

import { useState, type KeyboardEvent, type ReactNode } from "react"
import {
  CalendarIcon,
  ChevronDownIcon,
  CircleDotIcon,
  CircleXIcon,
  MapPinIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  WrenchIcon,
} from "lucide-react"

import { CountBadge, VOLUNTEER_STATUS_LABEL, VolunteerStatusChip } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { VolunteerStatus } from "@/lib/adapters"
import { SHIFTS, WEEKDAYS } from "@/lib/availability-slots"
import { capitalize } from "@/lib/format"

import {
  activeFilterCount,
  NO_FILTERS,
  toggleValue,
  type FilterOptions,
  type VolunteerFilters,
} from "../utils/volunteerFilters"

export type VolunteerFilterMenuProps = {
  filters: VolunteerFilters
  onChange: (filters: VolunteerFilters) => void
  options: FilterOptions
}

const STATUSES: VolunteerStatus[] = ["approved", "pending", "rejected"]

function matches(text: string, query: string) {
  return text.toLowerCase().includes(query.trim().toLowerCase())
}

/** A search box inside a menu. Typing stays in the box instead of jumping to a matching item. */
/**
 * Figma's "⌘X" on Clear filters (Ctrl+X off a Mac). In a search box it only
 * clears when nothing is selected there to cut, so cutting typed text still
 * works; the menu opens with focus in its search box, so the shortcut has to
 * work there too.
 */
function isClearShortcut(event: KeyboardEvent<HTMLElement>): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "x") return false
  const target = event.target
  return !(target instanceof HTMLInputElement && target.selectionStart !== target.selectionEnd)
}

function MenuSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex items-center gap-2 px-2 py-1.5 text-muted-foreground">
      <SearchIcon aria-hidden className="size-4 shrink-0" />
      <input
        type="search"
        aria-label={label}
        placeholder={`${label}…`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Typing stays in the box (the menu would jump to a matching item), but the
          // clear shortcut and the keys that leave the box go on to the menu.
          if (isClearShortcut(event)) return
          if (!["Escape", "Tab", "ArrowDown", "ArrowUp"].includes(event.key)) event.stopPropagation()
        }}
        className="min-w-0 flex-1 bg-transparent text-body-md text-foreground outline-none placeholder:text-tertiary-foreground [&::-webkit-search-cancel-button]:hidden"
      />
    </div>
  )
}

/** A searchable list of values to tick, for long lists (locations, skills, answers). */
function ValueList({
  label,
  values,
  selected,
  onToggle,
  empty,
}: {
  label: string
  values: string[]
  selected: string[]
  onToggle: (value: string) => void
  empty: string
}) {
  const [query, setQuery] = useState("")
  const shown = values.filter((value) => matches(value, query))
  return (
    <>
      {values.length > 6 && (
        <>
          <MenuSearch label={`Search ${label}`} value={query} onChange={setQuery} />
          <DropdownMenuSeparator />
        </>
      )}
      <div className="max-h-72 overflow-y-auto">
        {shown.length === 0 ? (
          <DropdownMenuItem disabled>{values.length === 0 ? empty : "No matches"}</DropdownMenuItem>
        ) : (
          shown.map((value) => (
            <DropdownMenuCheckboxItem
              key={value}
              checked={selected.includes(value)}
              onCheckedChange={() => onToggle(value)}
              closeOnClick={false}
            >
              <span className="max-w-64 truncate">{value}</span>
            </DropdownMenuCheckboxItem>
          ))
        )}
      </div>
    </>
  )
}

function Indicator({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="ml-auto flex items-center">
      <span aria-hidden className="flex">
        <CountBadge count={count} selected />
      </span>
      {/* Read as "Skills, 2 ticked" rather than the badge's bare number. */}
      <span className="sr-only">, {count} ticked</span>
    </span>
  )
}

type Category = { id: string; label: string; icon: ReactNode; indicator: ReactNode; content: ReactNode }

/**
 * Figma "Volunteer Directory / Filter": "Filter by" with Status, Availability,
 * Location, Skills and Custom fields, each opening its own list, and "Clear
 * filters". Figma's Program and Interests rows are left out: nothing stores
 * them.
 */
export function VolunteerFilterMenu({ filters, onChange, options }: VolunteerFilterMenuProps) {
  const [query, setQuery] = useState("")
  const count = activeFilterCount(filters)
  const update = (patch: Partial<VolunteerFilters>) => onChange({ ...filters, ...patch })

  const availabilityCount = filters.weekdays.length + filters.shifts.length
  const answerCount = Object.values(filters.answers).reduce((total, values) => total + values.length, 0)

  const categories: Category[] = [
    {
      id: "status",
      label: "Status",
      icon: <CircleDotIcon aria-hidden />,
      indicator:
        filters.statuses.length === 1 ? (
          <span className="ml-auto flex">
            <VolunteerStatusChip status={filters.statuses[0]} />
          </span>
        ) : (
          <Indicator count={filters.statuses.length} />
        ),
      content: STATUSES.map((status) => (
        <DropdownMenuCheckboxItem
          key={status}
          checked={filters.statuses.includes(status)}
          onCheckedChange={() => update({ statuses: toggleValue(filters.statuses, status) })}
          closeOnClick={false}
        >
          {VOLUNTEER_STATUS_LABEL[status]}
        </DropdownMenuCheckboxItem>
      )),
    },
    {
      id: "availability",
      label: "Availability",
      icon: <CalendarIcon aria-hidden />,
      indicator: <Indicator count={availabilityCount} />,
      content: (
        <>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Days</DropdownMenuLabel>
            {WEEKDAYS.map((day) => (
              <DropdownMenuCheckboxItem
                key={day}
                checked={filters.weekdays.includes(day)}
                onCheckedChange={() => update({ weekdays: toggleValue(filters.weekdays, day) })}
                closeOnClick={false}
              >
                {capitalize(day)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Times</DropdownMenuLabel>
            {SHIFTS.map((shift) => (
              <DropdownMenuCheckboxItem
                key={shift}
                checked={filters.shifts.includes(shift)}
                onCheckedChange={() => update({ shifts: toggleValue(filters.shifts, shift) })}
                closeOnClick={false}
              >
                {capitalize(shift)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        </>
      ),
    },
    {
      id: "location",
      label: "Location",
      icon: <MapPinIcon aria-hidden />,
      indicator: <Indicator count={filters.locations.length} />,
      content: (
        <ValueList
          label="locations"
          values={options.locations}
          selected={filters.locations}
          onToggle={(value) => update({ locations: toggleValue(filters.locations, value) })}
          empty="No locations yet"
        />
      ),
    },
    {
      id: "skills",
      label: "Skills",
      icon: <WrenchIcon aria-hidden />,
      indicator: <Indicator count={filters.skills.length} />,
      content: (
        <ValueList
          label="skills"
          values={options.skills}
          selected={filters.skills}
          onToggle={(value) => update({ skills: toggleValue(filters.skills, value) })}
          empty="No skills yet"
        />
      ),
    },
  ]

  const showCategory = (label: string) => matches(label, query)
  const showCustomFields = showCategory("Custom fields")

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" />}
        aria-label={count > 0 ? `Filters, ${count} applied` : "Filters"}
      >
        Filters
        {count > 0 && <CountBadge count={count} selected />}
        <ChevronDownIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-60"
        onKeyDown={(event) => {
          if (isClearShortcut(event)) {
            event.preventDefault()
            onChange(NO_FILTERS)
          }
        }}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Filter by</DropdownMenuLabel>
          <MenuSearch label="Filter" value={query} onChange={setQuery} />
        </DropdownMenuGroup>
        <DropdownMenuSeparator />

        {categories.filter((category) => showCategory(category.label)).map((category) => (
          <DropdownMenuSub key={category.id}>
            <DropdownMenuSubTrigger>
              {category.icon}
              {category.label}
              {category.indicator}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-56">{category.content}</DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}

        {showCustomFields && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <SlidersHorizontalIcon aria-hidden />
                Custom fields
                <Indicator count={answerCount} />
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-64">
                {options.questions.length === 0 ? (
                  <DropdownMenuItem disabled>No answers to filter on yet</DropdownMenuItem>
                ) : (
                  options.questions.map((question) => {
                    const selected = filters.answers[question.id] ?? []
                    return (
                      <DropdownMenuSub key={question.id}>
                        <DropdownMenuSubTrigger>
                          <span className="min-w-0 truncate">{question.question}</span>
                          <Indicator count={selected.length} />
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-64">
                          <ValueList
                            label="answers"
                            values={question.values}
                            selected={selected}
                            onToggle={(value) =>
                              update({ answers: { ...filters.answers, [question.id]: toggleValue(selected, value) } })
                            }
                            empty="No answers yet"
                          />
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    )
                  })
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={count === 0} onClick={() => onChange(NO_FILTERS)}>
          <CircleXIcon aria-hidden />
          Clear filters
          <DropdownMenuShortcut aria-hidden>⌘X</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
