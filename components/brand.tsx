import { cn } from "@/lib/utils"

/** Product name shown in the console chrome. */
export const BRAND_NAME = "Ym@ne IDA"

/** Logo mark (public/logo-mark.png) + name + tagline, used on the sign-in pages and in the sidebar. */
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
        // On dark surfaces the mark sits on a white tile: its road and ring are dark indigo.
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-mark.png" alt="" className="h-8 w-8 object-contain" />
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/logo-mark.png" alt="" className="h-10 w-10 shrink-0 object-contain" />
      )}
      <div className="min-w-0 leading-tight">
        <p className={cn("text-lg font-extrabold tracking-[-0.01em]", inverted ? "text-white" : "text-foreground")}>
          {BRAND_NAME}
        </p>
        <p className={cn("text-balance text-xs leading-snug", inverted ? "text-white/75" : "text-muted-foreground")}>{tagline}</p>
      </div>
    </div>
  )
}
