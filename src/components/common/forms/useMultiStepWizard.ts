"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { ZodError, ZodType } from "zod"

import { loadDraft, saveDraft } from "./wizardDraft"

export interface UseMultiStepWizardOptions {
  totalSteps: number
  /** Clamped into bounds. Defaults to 0. */
  initialStep?: number
  /** Saves the step values as a localStorage draft under this key and restores it on mount. */
  formId?: string
  /** A Zod schema per step that `next()` checks first; a step without one isn't checked. */
  stepSchemas?: ReadonlyArray<ZodType<unknown> | undefined>
  /** Each step's values before any saved draft is restored. */
  initialValues?: unknown[]
}

/** Shaped like Zod's safeParse result: the step's parsed (possibly transformed) data. */
export type WizardAdvanceResult = { success: true; data: unknown } | { success: false }

export interface UseMultiStepWizardResult {
  currentStepIndex: number
  isFirstStep: boolean
  isLastStep: boolean
  totalSteps: number
  /**
   * Checks the current step; if it passes, saves the parsed data and moves on
   * (staying put on the last step) and returns that data, so a Submit handler
   * needn't validate again. On failure sets `errors` and stays.
   */
  next: () => WizardAdvanceResult
  prev: () => void
  /** Jumps to a step without validating. Ignored when out of bounds. */
  goToStep: (index: number) => void
  /** Back to the initial step, errors cleared. */
  reset: () => void
  values: unknown[]
  /** Ignored when out of bounds. */
  setStepValue: (index: number, value: unknown) => void
  /** Field path -> message from the current step's last failed check, or null. */
  errors: Record<string, string> | null
}

function clampToBounds(index: number, totalSteps: number): number {
  return Math.max(0, Math.min(index, totalSteps - 1))
}

function isValidStepIndex(index: number, totalSteps: number): boolean {
  return Number.isInteger(index) && index >= 0 && index <= totalSteps - 1
}

function toErrorMap(error: ZodError): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form"
    if (!(key in errors)) {
      errors[key] = issue.message
    }
  }
  return errors
}

/** Headless state for a multi-step form: the current step, per-step values, Zod checks and an optional draft. */
export function useMultiStepWizard({
  totalSteps,
  initialStep = 0,
  formId,
  stepSchemas,
  initialValues,
}: UseMultiStepWizardOptions): UseMultiStepWizardResult {
  const [currentStepIndex, setCurrentStepIndex] = useState(() =>
    clampToBounds(initialStep, totalSteps)
  )
  const [values, setValues] = useState<unknown[]>(
    () => initialValues ?? Array.from({ length: totalSteps }, () => ({}))
  )
  const [errors, setErrors] = useState<Record<string, string> | null>(null)

  // `values` updated synchronously, so a click handler that calls setStepValue()
  // and then next() in the same tick checks the new data.
  const valuesRef = useRef(values)

  const commitValues = useCallback(
    (nextValues: unknown[]) => {
      valuesRef.current = nextValues
      setValues(nextValues)
      if (formId) saveDraft(formId, nextValues)
    },
    [formId]
  )

  // Restored after mount, not while rendering, so the server HTML and the
  // first client render match (localStorage doesn't exist on the server).
  useEffect(() => {
    if (!formId) return
    const draft = loadDraft<unknown[]>(formId)
    if (Array.isArray(draft)) {
      valuesRef.current = draft
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValues(draft)
    }
  }, [formId])

  const setStepValue = useCallback(
    (index: number, value: unknown) => {
      if (!isValidStepIndex(index, totalSteps)) return
      const nextValues = [...valuesRef.current]
      nextValues[index] = value
      commitValues(nextValues)
      // An edit clears the whole step's errors (simpler than tracking which
      // field changed); next() works them out again.
      if (index === currentStepIndex) {
        setErrors(null)
      }
    },
    [commitValues, currentStepIndex, totalSteps]
  )

  const goToStep = useCallback(
    (index: number) => {
      if (!isValidStepIndex(index, totalSteps)) return
      setErrors(null)
      setCurrentStepIndex(index)
    },
    [totalSteps]
  )

  const next = useCallback((): WizardAdvanceResult => {
    const activeValues = valuesRef.current
    const schema = stepSchemas?.[currentStepIndex]
    let dataForStep = activeValues[currentStepIndex]

    if (schema) {
      const result = schema.safeParse(dataForStep)
      if (!result.success) {
        setErrors(toErrorMap(result.error))
        return { success: false }
      }

      setErrors(null)
      dataForStep = result.data
      const nextValues = [...activeValues]
      nextValues[currentStepIndex] = result.data
      commitValues(nextValues)
    } else {
      setErrors(null)
    }

    setCurrentStepIndex((current) => clampToBounds(current + 1, totalSteps))
    return { success: true, data: dataForStep }
  }, [commitValues, currentStepIndex, stepSchemas, totalSteps])

  const prev = useCallback(() => {
    setErrors(null)
    setCurrentStepIndex((current) => clampToBounds(current - 1, totalSteps))
  }, [totalSteps])

  const reset = useCallback(() => {
    setErrors(null)
    setCurrentStepIndex(clampToBounds(initialStep, totalSteps))
  }, [initialStep, totalSteps])

  return {
    currentStepIndex,
    isFirstStep: currentStepIndex === 0,
    isLastStep: currentStepIndex === totalSteps - 1,
    totalSteps,
    next,
    prev,
    goToStep,
    reset,
    values,
    setStepValue,
    errors,
  }
}
