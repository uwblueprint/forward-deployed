import { useSearchParams } from "next/navigation"
import { useState } from "react"

/**
 * State that starts from the page's `?name=` parameter and follows it when
 * the address changes under the page (Back/Forward, a link to the same page).
 */
export function useSearchParamState<T>(name: string, fromParam: (param: string | null) => T) {
  const param = useSearchParams().get(name)
  const [value, setValue] = useState(() => fromParam(param))
  const [seenParam, setSeenParam] = useState(param)
  if (param !== seenParam) {
    setSeenParam(param)
    setValue(fromParam(param))
  }
  return [value, setValue] as const
}
