import Image from "next/image"
import type { ReactNode } from "react"

export interface OnboardingLayoutProps {
  children: ReactNode
  /** The organization's line under the logo; Blueprint's own when unset. */
  tagline?: string | null
  /** The organization's one photo for the panel, shown desaturated; the built-in team photo when unset. */
  imageUrl?: string | null
}

/**
 * The wizard's split layout: the same brand panel as the sign-in screens on
 * the left (logo, tagline, team photo, grain texture), the active step on the
 * right. Figma draws the panel identically on both pages, so its positions
 * match AuthShell: the frame starts at y=-18, putting the logo at 86, the
 * tagline at 159 and the photo at 282.
 *
 * The left panel is a fixed 670px (the frame's own width at its 1440px
 * canvas): the content side absorbs any extra window width. The organisation
 * can set the tagline and the photo (Settings > Organization); note 607:8687
 * says the one image fills the panel's width and is shown black and white.
 * Unset, both are the Blueprint ones the frames show.
 */
export function OnboardingLayout({ children, tagline = null, imageUrl = null }: OnboardingLayoutProps) {
  return (
    <div className="flex h-screen w-full overflow-y-auto">
      <div className="relative hidden w-[670px] shrink-0 overflow-hidden bg-primary lg:block">
        {imageUrl ? (
          // The organisation's photo, full panel width, desaturated by the app. A storage URL, so a plain img.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="absolute top-[282px] left-0 h-[calc(100%-282px)] w-full object-cover object-top grayscale" />
        ) : (
          // Drawn at 1014x761 from x=-164; it stretches down on taller screens rather than leaving a strip.
          <div className="absolute top-[282px] bottom-0 left-[-164px] min-h-[761px] w-[1014px]">
            <Image src="/onboarding/team-photo.png" alt="" fill sizes="1014px" className="object-cover object-top" priority />
          </div>
        )}
        {/* Fades the solid header colour into the photo. */}
        <div className="absolute inset-x-0 top-[282px] h-[438px] bg-linear-to-b from-primary to-primary/0" />
        {/* A flat brand-colour wash over the photo for legibility. */}
        <div className="absolute inset-x-0 top-[416px] bottom-0 bg-primary opacity-40" />
        {/* Grain texture, stretched over the whole panel and colour-dodged. */}
        <div className="pointer-events-none absolute inset-0 bg-[url(/onboarding/texture.jpg)] bg-size-[100%_100%] opacity-50 mix-blend-color-dodge" />
        <Image
          src="/auth/blueprint-logo.png"
          alt="Blueprint"
          width={205}
          height={47}
          priority
          className="absolute top-[86px] left-[59px] h-[47px] w-[205px]"
        />
        <p className="absolute top-[159px] left-[59px] max-w-[317px] text-body-lg text-primary-foreground">
          {tagline ?? "Blueprint is a design team that builds bespoke tech for local and global nonprofits."}
        </p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
