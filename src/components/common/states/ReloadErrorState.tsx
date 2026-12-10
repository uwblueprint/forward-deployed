"use client"

import { useRouter } from "next/navigation"

import { ErrorState, type ErrorStateProps } from "./ErrorState"

/**
 * ErrorState for a Server Component that failed to load its data: "Try again"
 * re-runs the page's server components in place (router.refresh), so a server
 * page can offer a retry without a client wrapper of its own.
 */
export function ReloadErrorState(props: Omit<ErrorStateProps, "onRetry">) {
  const router = useRouter()
  return <ErrorState {...props} onRetry={() => router.refresh()} />
}
