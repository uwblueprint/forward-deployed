import Image from "next/image"

/** The UW Blueprint mark, shown as a circle. Decorative: the title beside it names the app. */
export function BrandMark() {
  return <Image src="/brand/uwblueprint.png" alt="" width={32} height={32} className="size-8 shrink-0 rounded-full" />
}
