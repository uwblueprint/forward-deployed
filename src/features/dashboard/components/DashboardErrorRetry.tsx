"use client"

import { useRouter } from "next/navigation"

import { ErrorState, type ErrorStateProps } from "@/components/common/states"

/**
 * ErrorState needs a client caller for onRetry (see its own doc comment).
 * Retrying here just re-runs the Server Component that fetched the data.
 */
export function DashboardErrorRetry(props: Omit<ErrorStateProps, "onRetry">) {
  const router = useRouter()
  return <ErrorState {...props} onRetry={() => router.refresh()} />
}
