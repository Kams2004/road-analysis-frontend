"use client"

/** Bits shared by the observed-places list and its map viewer. */
import { openLightbox, type LightboxItem } from "@/components/image-lightbox"
import { resolveMinioUrl } from "@/lib/api"
import { cn } from "@/lib/utils"
import type { ObservedPlace } from "@/lib/road-risk-api"

/** The trace of the place under review: a magenta OpenStreetMap never uses for roads (orange, salmon,
 * yellow, white, red), outlined in dark violet (a white outline melts into the white minor roads). */
export const TRACE_COLOUR = "#d01bc4"
export const TRACE_CASING = "#3b0a45"

/** Review status colours of the OTHER places' dots on the map (same hues as the status chips). */
export const STATUS_COLOUR: Record<ObservedPlace["status"], string> = {
  candidate: "#d97706",
  confirmed: "#059669",
  rejected: "#64748b",
}

/** Seconds into the video as m:ss. */
export function fmtVideoTime(s: number) {
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`
}

/** The pictures of a list as lightbox items (in-app viewer: zoom, previous / next — never a new tab). */
export function lightboxItems(frames: { role: string; url: string }[], t: (k: string) => string, caption?: string): LightboxItem[] {
  return frames.map((f) => ({ src: resolveMinioUrl(f.url), title: t(`arr.obs.role.${f.role}`), subtitle: caption ?? null }))
}

/** The pictures of a place or a pass (approach / middle / exit, or a view); a click opens them in the
 * in-app viewer, on that picture, with the others one arrow away. */
export function Frames({ frames, t, small, fit, caption, numbered }: {
  frames: { role: string; url: string }[]
  t: (k: string) => string
  small?: boolean
  fit?: boolean            // share the width (up to three side by side) instead of scrolling
  caption?: string         // shown under the title in the viewer (what the pictures are of)
  numbered?: boolean       // 1, 2, 3 on the pictures: the same numbers as their markers on the map
}) {
  if (!frames?.length) return <p className="mt-2 text-xs italic text-muted-foreground">{t("arr.obs.noFrames")}</p>
  const items = lightboxItems(frames, t, caption)
  return (
    <div className={cn("mt-2 gap-2", fit ? "grid grid-cols-3" : "flex overflow-x-auto")}>
      {frames.map((f, i) => {
        const src = items[i].src
        return src ? (
          <button key={f.url} type="button" onClick={() => openLightbox(items, i)}
                  title={t("arr.obs.map.zoomPicture")}
                  className={cn("group relative rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                fit ? "min-w-0" : "shrink-0")}>
            {numbered && (
              <span className="absolute left-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-gray-900 text-[11px] font-bold text-white ring-2 ring-white">
                {i + 1}
              </span>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={t(`arr.obs.role.${f.role}`)} loading="lazy"
                 className={cn("cursor-zoom-in rounded object-cover transition-opacity group-hover:opacity-90",
                               fit ? "aspect-video w-full" : small ? "h-20 w-36" : "h-32 w-56")} />
            <span className="mt-0.5 block text-center text-[11px] text-muted-foreground">{t(`arr.obs.role.${f.role}`)}</span>
          </button>
        ) : null
      })}
    </div>
  )
}
