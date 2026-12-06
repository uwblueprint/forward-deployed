import Image from "next/image"
import type { ReactNode } from "react"

export interface OnboardingLayoutProps {
  children: ReactNode
}

/**
 * The frozen design's split layout: a brand panel on the left (logo,
 * tagline, team photo, grain texture - assets pulled from the Figma file
 * itself via its MCP server, not redrawn), the active screen (wizard step
 * or status screen) on the right. Used for both the wizard and the
 * post-submit status screens, same as the Figma frames.
 *
 * The left panel is a fixed 670px (the frame's own width at its 1440px
 * canvas) rather than a percentage - Figma's intent is a constant-width
 * brand panel with the content side absorbing any extra window width, not
 * a panel that keeps growing on wide monitors.
 */
export function OnboardingLayout({ children }: OnboardingLayoutProps) {
  return (
    <div className="flex h-screen w-full overflow-y-auto">
      <div className="relative hidden w-[670px] shrink-0 overflow-hidden bg-primary lg:block">
        {/*
          Photo occupies the bottom ~72% of the panel (300/1060 down from the top) - the top is
          solid brand color behind the logo. The image itself is sized and positioned at Figma's
          exact fixed pixel box (1014x761 at left:-164) rather than `fill`+`object-cover`, which
          would instead crop based on the *container's* height - since the panel is a fixed 670px
          width but the viewport height varies, that let the zoom level drift with window height.
          Locking the box to Figma's own numbers keeps the crop/zoom identical at every height.
        */}
        <div className="absolute inset-x-0 bottom-0 top-[28.3%] overflow-hidden">
          <div className="absolute left-[-164px] top-0 h-[761px] w-[1014px]">
            <Image src="/onboarding/team-photo.png" alt="" fill sizes="1014px" className="object-cover" priority />
          </div>
        </div>
        {/* Fades the solid header color into the photo. */}
        <div className="absolute inset-x-0 top-[28.3%] h-[41.3%] bg-gradient-to-b from-primary to-transparent" />
        {/* A flat brand-color wash over the photo for legibility. */}
        <div className="absolute inset-x-0 bottom-0 top-[41%] bg-primary opacity-40" />
        {/* Grain texture, screen-blended over everything. */}
        <div className="pointer-events-none absolute inset-0 mix-blend-color-dodge opacity-50">
          <Image src="/onboarding/texture.jpg" alt="" fill sizes="670px" className="object-cover" />
        </div>
        <div className="absolute inset-0 flex flex-col p-14 text-primary-foreground">
          <Image src="/onboarding/logo.png" alt="Blueprint" width={205} height={87} priority />
          <p className="text-body-lg mt-4 max-w-xs">
            Blueprint is a design team that builds bespoke tech for local and global nonprofits.
          </p>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
