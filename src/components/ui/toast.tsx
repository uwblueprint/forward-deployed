"use client"

import * as React from "react"
import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import { CheckIcon, InfoIcon, XIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Figma "Toast" types. */
type ToastType = "default" | "success" | "error" | "info"

type ToastButton = {
  label: string
  onClick?: () => void
}

type ToastOptions = {
  title: React.ReactNode
  description?: React.ReactNode
  /** Defaults to "default". An error is announced at once; the others politely. */
  type?: ToastType
  /** Milliseconds before it closes itself; 0 keeps it open. Defaults to 5000. */
  timeout?: number
  /** A primary button ("Continue"). The toast closes after its onClick. */
  action?: ToastButton
  /** A secondary button ("Cancel") that closes the toast. */
  cancel?: ToastButton
  /** Reusing an id replaces that toast instead of adding another. */
  id?: string
}

type ToastData = {
  action?: ToastButton
  cancel?: ToastButton
}

// One manager for the app, so toast() works from any event handler without a hook.
// Only call it on the client (event handlers, effects), never while rendering.
const toastManager = ToastPrimitive.createToastManager<ToastData>()

/** Shows a toast in the <Toaster /> mounted by the root layout. Returns its id. */
function toast({ action, cancel, type = "default", ...options }: ToastOptions): string {
  return toastManager.add({
    ...options,
    type,
    priority: type === "error" ? "high" : "low",
    data: { action, cancel },
  })
}

type ToastShortcutOptions = Omit<ToastOptions, "title" | "type">

toast.success = (title: React.ReactNode, options?: ToastShortcutOptions) =>
  toast({ ...options, title, type: "success" })
toast.error = (title: React.ReactNode, options?: ToastShortcutOptions) =>
  toast({ ...options, title, type: "error" })
toast.info = (title: React.ReactNode, options?: ToastShortcutOptions) =>
  toast({ ...options, title, type: "info" })
/** Closes one toast, or all of them with no id. */
toast.dismiss = (id?: string) => toastManager.close(id)

// Figma draws a check in all four types. Error and info use their own glyph here so the
// icon, not only its colour, matches the message.
const ICONS: Record<ToastType, { icon: LucideIcon; className: string }> = {
  default: { icon: CheckIcon, className: "text-foreground" },
  success: { icon: CheckIcon, className: "text-success-icon" },
  error: { icon: XIcon, className: "text-danger" },
  info: { icon: InfoIcon, className: "text-info" },
}

function isToastType(value: string | undefined): value is ToastType {
  return value !== undefined && value in ICONS
}

function ToastItem({ toast: item }: { toast: ToastPrimitive.Root.ToastObject<ToastData> }) {
  const { close } = ToastPrimitive.useToastManager<ToastData>()
  const type = isToastType(item.type) ? item.type : "default"
  const { icon: Icon, className: iconClassName } = ICONS[type]
  const { action, cancel } = item.data ?? {}

  return (
    // Figma: 430px, bg/primary, 1px border/subtle, 8px radius, 16px padding, `elevated` shadow.
    <ToastPrimitive.Root
      toast={item}
      // Swiped away towards the corner it sits in.
      swipeDirection={["up", "right"]}
      data-slot="toast"
      className="relative w-full translate-x-(--toast-swipe-movement-x) translate-y-(--toast-swipe-movement-y) rounded-xl border border-border bg-card p-4 text-card-foreground shadow-elevated transition-[opacity,translate] duration-200 select-none data-ending-style:opacity-0 data-limited:hidden data-starting-style:-translate-y-2 data-starting-style:opacity-0 data-swiping:transition-none"
    >
      <ToastPrimitive.Content className="grid grid-cols-[1.5rem_1fr] gap-x-2 pr-8">
        <span aria-hidden className={cn("flex size-6 items-center justify-center", iconClassName)}>
          <Icon className="size-4" />
        </span>
        <ToastPrimitive.Title className="self-center text-header-sm text-foreground" />
        <ToastPrimitive.Description className="col-start-2 mt-[3px] text-body-sm text-foreground" />
        {(action || cancel) && (
          <div className="col-span-full mt-3 -mr-8 flex flex-wrap justify-end gap-2">
            {cancel && (
              <ToastPrimitive.Close render={<Button variant="outline" />} onClick={cancel.onClick}>
                {cancel.label}
              </ToastPrimitive.Close>
            )}
            {action && (
              <ToastPrimitive.Action
                render={<Button />}
                onClick={() => {
                  action.onClick?.()
                  close(item.id)
                }}
              >
                {action.label}
              </ToastPrimitive.Action>
            )}
          </div>
        )}
      </ToastPrimitive.Content>
      <ToastPrimitive.Close
        aria-label="Dismiss notification"
        render={<Button variant="outline" size="icon-sm" className="absolute top-4 right-4" />}
      >
        <XIcon aria-hidden />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  )
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager<ToastData>()
  return toasts.map((item) => <ToastItem key={item.id} toast={item} />)
}

/**
 * Renders the toasts raised with toast(). Mount once, in the root layout. The
 * viewport is a "Notifications" landmark (F6 moves focus into it) and announces
 * each toast as it appears.
 */
function Toaster({ timeout, limit }: Pick<ToastPrimitive.Provider.Props, "timeout" | "limit">) {
  return (
    <ToastPrimitive.Provider toastManager={toastManager} timeout={timeout} limit={limit}>
      <ToastPrimitive.Portal>
        {/* Top right, newest on top, as Figma draws it (1126:30992, 1622:47458), so it stays clear
            of the pinned footer bars of forms and modals that hold the buttons raising it. 104px down,
            below the top bar's menu button and a modal's or flyout's close button, which Figma's
            frame covers (hovering a toast pauses it, so it would sit there). Above dialogs (z-50,
            mounted later), since a modal's own actions raise most toasts. */}
        <ToastPrimitive.Viewport className="fixed top-26 right-4 z-60 flex w-[430px] max-w-[calc(100vw-2rem)] flex-col gap-2 outline-none">
          <ToastList />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  )
}

export { Toaster, toast }
export type { ToastOptions, ToastType }
