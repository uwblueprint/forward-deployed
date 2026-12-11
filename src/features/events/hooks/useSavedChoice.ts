"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

/**
 * A roster cell's choice that saves as soon as it is made. The choice shows at
 * once and goes back if `save` returns a problem; either way the page
 * refreshes (the row may have changed under us), and the cell follows the
 * server again once the refreshed row arrives.
 */
export function useSavedChoice<T>(
  current: T | null,
  onError: (message: string | null) => void,
  save: (next: T) => Promise<string | null>
) {
  const router = useRouter()
  const [saving, startSaving] = useTransition()
  const [shown, setShown] = useState(current)
  const [synced, setSynced] = useState(current)
  if (current !== synced) {
    setSynced(current)
    setShown(current)
  }

  function choose(next: T) {
    if (next === shown) return
    onError(null)
    setShown(next)
    startSaving(async () => {
      const problem = await save(next)
      if (problem) {
        setShown(current)
        onError(problem)
      }
      router.refresh()
    })
  }

  return { shown, saving, choose }
}
