"use client"

import * as React from "react"
import { SearchIcon, XIcon } from "lucide-react"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

type SearchFieldProps = Omit<
  React.ComponentProps<"input">,
  "size" | "value" | "defaultValue"
> & {
  value?: string
  defaultValue?: string
  /** Called with the new text on every change, including the clear button. */
  onValueChange?: (value: string) => void
  /** Figma field sizes: Large 40, Medium 32 (default), Small 28. */
  size?: "lg" | "default" | "sm"
  /** Accessible name of the clear button. */
  clearLabel?: string
  /** Classes for the input itself; `className` goes on the field box (width, margins). */
  inputClassName?: string
}

/**
 * Figma "field" with the search icon in front and a clear (x) button at the end once
 * there is text. Works controlled (`value` + `onChange` or `onValueChange`) or
 * uncontrolled. Clearing goes through the input's own change event, so `onChange`,
 * `onValueChange` and forms reading the input all see it. It is `type="search"` (role
 * searchbox) unless `type` says otherwise. Always give it an accessible name.
 */
function SearchField({
  value,
  defaultValue,
  onChange,
  onValueChange,
  size = "default",
  clearLabel = "Clear search",
  className,
  inputClassName,
  type = "search",
  disabled,
  readOnly,
  ref,
  ...props
}: SearchFieldProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null)
  const [uncontrolledValue, setUncontrolledValue] = React.useState(defaultValue ?? "")
  const isControlled = value !== undefined
  const text = isControlled ? value : uncontrolledValue

  const setRefs = React.useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    },
    [ref]
  )

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (!isControlled) setUncontrolledValue(event.target.value)
    onChange?.(event)
    onValueChange?.(event.target.value)
  }

  function clear() {
    const input = inputRef.current
    if (!input) return
    // Set the value the way typing does, so React fires onChange for it.
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
    setValue?.call(input, "")
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.focus()
  }

  return (
    <InputGroup size={size} className={className}>
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        {...props}
        ref={setRefs}
        type={type}
        value={text}
        disabled={disabled}
        readOnly={readOnly}
        onChange={handleChange}
        className={cn(
          "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none",
          inputClassName
        )}
      />
      {text !== "" && !disabled && !readOnly && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label={clearLabel} onClick={clear}>
            <XIcon aria-hidden className="text-tertiary-foreground" />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

export { SearchField }
export type { SearchFieldProps }
