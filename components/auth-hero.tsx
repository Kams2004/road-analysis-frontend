"use client"

import { BrandLockup } from "@/components/brand"
import { WaveLine } from "@/components/wave-line"
import { useT } from "@/lib/i18n"

const HERO_SRC = encodeURI("/Tropical Highway to the Coast.png")

/**
 * Left-hand panel of the sign-in page: the coastal highway photo under the charter's see-through
 * blue tint, the product promise over it, and the double wave line as its bottom edge.
 */
export function AuthHero() {
  const t = useT()
  return (
    <div className="relative hidden overflow-hidden bg-[#1F3F86] lg:block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={HERO_SRC}
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-[58%_center]"
      />
      <div className="absolute inset-0 bg-[rgba(24,68,168,0.58)]" />
      {/* Indigo at the top (logo) and bottom (headline) so the white text stays readable. */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#171C48]/55 via-transparent to-[#171C48]/85" />
      <div className="relative flex h-full flex-col justify-between p-10 pb-16">
        <BrandLockup tagline={t("auth.subtitle")} inverted />
        <div className="max-w-sm">
          <h2 className="text-balance text-4xl font-extrabold leading-tight tracking-[-0.01em] text-white">{t("auth.heroTitle")}</h2>
          <p className="mt-4 text-base text-white/85">{t("auth.heroText")}</p>
        </div>
      </div>
      <WaveLine swell="var(--card)" onDark className="absolute inset-x-0 bottom-0 h-9" />
    </div>
  )
}
