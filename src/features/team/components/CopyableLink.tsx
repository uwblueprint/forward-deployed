"use client"

import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export type CopyableLinkProps = {
  link: string
  label: string
}

/** A read-only link with a Copy button. If the clipboard call fails, the text is left selectable so it can be copied manually. */
export function CopyableLink({ link, label }: CopyableLinkProps) {
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      inputRef.current?.select()
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <Input ref={inputRef} readOnly value={link} aria-label={label} onFocus={(event) => event.currentTarget.select()} />
        <Button type="button" variant="outline" onClick={copy} aria-live="polite">
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="text-body-sm text-muted-foreground">This link won&apos;t be shown again. Copy it now.</p>
    </div>
  )
}
