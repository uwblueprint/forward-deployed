/**
 * Loading skeletons shaped like the event cards and modal, so the page doesn't
 * jump when data arrives. Empty and error states use the shared components in
 * @/components/common/states.
 */
import { ModalBody } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

import { EventModalHeader } from "./EventModal"

export function EventListLoading() {
  return (
    <div aria-busy="true" aria-label="Loading events" className="grid gap-4 lg:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex gap-4 rounded-xl border p-4">
          <Skeleton className="size-24 shrink-0 rounded-lg sm:size-32" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="ml-auto h-6 w-20 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** The event while it loads. Inside EventModal it brings the modal's heading so the dialog keeps its name. */
export function EventDetailLoading({ variant = "page" }: { variant?: "page" | "modal" }) {
  const skeleton = (
    <div aria-busy="true" aria-label="Loading event" className="grid gap-6 p-6 md:grid-cols-[2fr_3fr]">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  )
  if (variant === "page") return skeleton
  return (
    <>
      <EventModalHeader title="Register for Event" />
      <ModalBody className="p-0">{skeleton}</ModalBody>
    </>
  )
}
