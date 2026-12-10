"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/common/states";

// Catches errors from every staff page, inside the shell, so the sidebar stays usable.
// The thrown error is only logged, never shown: its message can leak internals.
export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Figma state card ("Data unavailable"), centred in the content area like the dashboard's.
  // h1: the shell's top bar title is not a heading, so this is the page heading.
  return (
    <div className="flex min-h-full items-center justify-center">
      <ErrorState variant="card" titleAs="h1" onRetry={retry} className="max-w-167" />
    </div>
  );
}
