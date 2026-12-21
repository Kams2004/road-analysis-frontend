import { cn } from "@/lib/utils"

/** Product name shown in the console chrome. */
export const BRAND_NAME = "Waka Fine"

/**
 * Logo mark (public/logo-mark.png) + name + tagline, used on the sign-in pages and in the sidebar.
 * The logo is drawn for navy: its car and its road are white and its yellow would not show on white.
 * `inverted` is for navy surfaces; elsewhere the mark brings its own navy tile and the name is written in ink.
 */
export function BrandLockup({
  tagline,
  inverted = false,
  className,
}: {
  tagline: string
  inverted?: boolean
  className?: string
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      {inverted ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/logo-mark.png" alt="" className="h-11 w-11 shrink-0 object-contain" />
      ) : (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sidebar">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-mark.png" alt="" className="h-9 w-9 object-contain" />
        </span>
      )}
      <div className="min-w-0 leading-tight">
        {inverted ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/logo-wordmark.png" alt={BRAND_NAME} width={360} height={57} className="mb-1 h-[17px] w-auto" />
        ) : (
          <p className="text-lg font-extrabold tracking-[-0.01em] text-foreground">{BRAND_NAME}</p>
        )}
        <p className={cn("text-balance text-xs leading-snug", inverted ? "text-white/75" : "text-muted-foreground")}>{tagline}</p>
      </div>
    </div>
  )
}
