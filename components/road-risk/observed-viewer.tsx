"use client"

/**
 * Review of one observed place on a map, before confirming or rejecting it: the stretch of road on
 * the map (routed road, or the straight line when routing is unavailable), its measurements, its
 * pictures and every pass; Confirm / Reject, Previous / Next (also ← →), across the pages of the list.
 * The parent owns the list and the decisions; this only shows and asks.
 */
import { PassesSkeleton } from "./skeletons"
import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { Check, ChevronLeft, ChevronRight, ExternalLink, Loader2, MapPin, RotateCcw, X } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { parseUtc } from "@/components/dashboard/types"
import { fetchRoutePreview } from "@/lib/routes-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { arrApi, type LatLon, type ObservedPlace, type Pass } from "@/lib/road-risk-api"
import { openLightbox } from "@/components/image-lightbox"
import { resolveMinioUrl } from "@/lib/api"
import { Frames, TRACE_CASING, TRACE_COLOUR, fmtVideoTime, lightboxItems } from "./observed-shared"
import type { MapPicture } from "./observed-map"

const ObservedMap = dynamic(() => import("./observed-map"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-muted" />,
})

const STATUS_TONE: Record<string, string> = {
  candidate: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  confirmed: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  rejected: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
}

type Path = { line: LatLon[]; approximate: boolean }

export function ObservedViewer({
  place, items, position, total, hasPrev, hasNext, busy, canEdit, label, facts,
  onPrev, onNext, onSelect, onDecide, onClose,
}: {
  place: ObservedPlace
  items: ObservedPlace[]
  position: number
  total: number
  hasPrev: boolean
  hasNext: boolean
  busy: boolean
  canEdit: boolean
  label: (p: ObservedPlace) => string
  facts: (st: Record<string, any>) => string
  onPrev: () => void
  onNext: () => void
  onSelect: (id: string) => void
  onDecide: (p: ObservedPlace, s: ObservedPlace["status"]) => void
  onClose: () => void
}) {
  const { t, locale } = useI18n()
  const paths = useRef<Map<string, Path>>(new Map())
  const [path, setPath] = useState<Path | null>(null)
  const passCache = useRef<Map<string, Pass[]>>(new Map())
  const [passes, setPasses] = useState<Pass[] | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // the road of the place: the trace stored by the analysis; for places analysed before it was kept,
  // routed once per place, else the straight start → middle → end line
  useEffect(() => {
    const stored = place.stats?.path as LatLon[] | undefined
    if (stored && stored.length > 1) { setPath({ line: stored, approximate: false }); return }
    const known = paths.current.get(place.id)
    if (known) { setPath(known); return }
    setPath(null)
    let alive = true
    const straight: Path = { line: [place.start, [place.lat, place.lon], place.end], approximate: true }
    fetchRoutePreview(place.start, place.end, false)
      .then((r) => {
        const route = r[0]
        const direct = metres(place.start, place.end)
        // a routed detour (other carriageway, one-way loop) would show the wrong road
        const ok = route.geometry.length > 1 && route.distance_m <= direct * 2.5 + 250
        return ok ? { line: route.geometry, approximate: false } : straight
      })
      .catch(() => straight)
      .then((p) => {
        paths.current.set(place.id, p)
        if (alive) setPath(p)
      })
    return () => { alive = false }
  }, [place])

  useEffect(() => {
    const known = passCache.current.get(place.id)
    if (known) { setPasses(known); return }
    setPasses(null)
    let alive = true
    arrApi.passes(place.id)
      .then((p) => { passCache.current.set(place.id, p); if (alive) setPasses(p) })
      .catch(() => { if (alive) setPasses([]) })
    return () => { alive = false }
  }, [place.id])

  // ← → move between places (not while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return
      if (document.querySelector("[data-lightbox]")) return      // the zoom viewer's arrows move between pictures
      if (e.key === "ArrowLeft" && hasPrev) { e.preventDefault(); onPrev() }
      if (e.key === "ArrowRight" && hasNext) { e.preventDefault(); onNext() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [hasPrev, hasNext, onPrev, onNext])

  // pictures with a known spot, numbered as in the panel (1 approach, 2 middle, 3 exit)
  const pictures: (MapPicture & { frame: number })[] = (place.frames ?? []).flatMap((f, i) =>
    f.pos ? [{ pos: f.pos, n: i + 1, label: t(`arr.obs.role.${f.role}`), src: resolveMinioUrl(f.url), frame: i }] : [])
  const openPicture = (frame: number) => openLightbox(lightboxItems(place.frames, t, label(place)), frame)
  const osm = `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=17/${place.lat}/${place.lon}`
  const decided = place.status !== "candidate"

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent
        showCloseButton={false}
        // focus lands on the details panel, not on a button that would look pressed
        onOpenAutoFocus={(e) => { e.preventDefault(); panelRef.current?.focus() }}
        className="flex h-[100dvh] max-h-[100dvh] max-w-full flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[88vh] sm:max-w-[calc(100%-2rem)] sm:rounded-xl lg:flex-row xl:max-w-6xl"
      >
        {/* map */}
        <div className="relative h-[40vh] shrink-0 bg-muted lg:h-auto lg:min-w-0 lg:flex-1">
          <ObservedMap
            place={place}
            path={path?.line ?? null}
            approximate={path?.approximate ?? true}
            others={items}
            pictures={pictures}
            onSelect={onSelect}
            onPicture={(i) => openPicture(pictures[i].frame)}
            labels={{
              start: t("arr.obs.map.start"), middle: t("arr.obs.map.middle"), end: t("arr.obs.map.end"),
              other: (o) => `${label(o)} · ${t(`arr.obs.status.${o.status}`)}`,
            }}
          />
          {/* legend */}
          {/* phones: compact, at the top beside the zoom buttons (the map credit stays visible below);
              from lg: a column at the bottom left */}
          <div className="pointer-events-none absolute left-14 right-2 top-2 z-[400] rounded-lg border border-border bg-card/95 px-2.5 py-1.5 text-xs shadow-sm lg:bottom-3 lg:left-3 lg:right-auto lg:top-auto lg:px-3 lg:py-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:block lg:space-y-1">
              <div className="flex items-center gap-1.5 lg:gap-2">
                <span className="h-[5px] w-5 rounded-full" style={{ background: TRACE_COLOUR, boxShadow: `0 0 0 1.5px ${TRACE_CASING}` }} />
                {t("arr.obs.map.trace")}
              </div>
              <div className="flex items-center gap-1.5 lg:gap-2">
                <span className="h-3 w-3 rounded-full border-[3px] bg-white" style={{ borderColor: TRACE_CASING }} />
                {t("arr.obs.map.start")}
              </div>
              <div className="flex items-center gap-1.5 lg:gap-2">
                <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: TRACE_CASING }} />
                {t("arr.obs.map.middle")}
              </div>
              <div className="flex items-center gap-1.5 lg:gap-2">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
                  <path d="M12 2 L20.5 20.5 L12 16 L3.5 20.5 Z" fill={TRACE_COLOUR} stroke={TRACE_CASING} strokeWidth={2} />
                </svg>
                {t("arr.obs.map.end")}
              </div>
              {pictures.length > 0 && (
                <div className="flex items-center gap-1.5 lg:gap-2">
                  <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-gray-900 text-[9px] font-bold text-white">1</span>
                  {t("arr.obs.map.picturesLegend")}
                </div>
              )}
            </div>
            {path === null && (
              <div className="mt-1.5 flex items-center gap-1.5 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />{t("arr.obs.map.routing")}</div>
            )}
            {path?.approximate && <div className="mt-1.5 max-w-[14rem] text-muted-foreground">{t("arr.obs.map.approximate")}</div>}
          </div>
        </div>

        {/* details */}
        <div ref={panelRef} tabIndex={-1}
             className="flex min-h-0 flex-1 flex-col border-t border-border bg-card outline-none lg:w-[24rem] lg:flex-none lg:border-l lg:border-t-0">
          <div className="border-b border-border px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <DialogTitle className="text-base font-semibold leading-snug">{label(place)}</DialogTitle>
                <DialogDescription className="sr-only">{t("arr.obs.map.description")}</DialogDescription>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", STATUS_TONE[place.status])}>{t(`arr.obs.status.${place.status}`)}</span>
                  <span className="text-xs text-muted-foreground">{t("arr.obs.passes", { n: place.passes, v: place.jobs })}</span>
                  {place.stats?.on_map === false && (
                    <span className="rounded bg-sky-500/10 px-1.5 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-300" title={t("arr.obs.map.offMapHint")}>
                      {t("arr.obs.map.offMap")}
                    </span>
                  )}
                </div>
              </div>
              <Button variant="ghost" size="icon" className="-mr-2 -mt-1 h-8 w-8 shrink-0" onClick={onClose} aria-label={t("arr.obs.map.close")}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <Button variant="outline" size="sm" className="h-8 gap-1" disabled={!hasPrev || busy} onClick={onPrev}>
                <ChevronLeft className="h-4 w-4" />{t("arr.obs.map.prev")}
              </Button>
              <span className="text-xs tabular-nums text-muted-foreground" title={t("arr.obs.map.keys")}>
                {t("arr.obs.map.position", { i: position.toLocaleString(locale), n: total.toLocaleString(locale) })}
              </span>
              <Button variant="outline" size="sm" className="h-8 gap-1" disabled={!hasNext || busy} onClick={onNext}>
                {t("arr.obs.map.next")}<ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
            <section>
              <p className="text-sm">{facts(place.stats ?? {}) || "—"}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                <MapPin className="h-3 w-3" />
                <span className="tabular-nums">{place.lat.toFixed(5)}, {place.lon.toFixed(5)}</span>
                {place.last_seen && <span>· {t("arr.obs.map.lastSeen", { d: parseUtc(place.last_seen).toLocaleDateString(locale) })}</span>}
              </p>
              {place.reviewed_by && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("arr.obs.reviewedBy", { who: place.reviewed_by })}
                  {place.reviewed_at && <> · {parseUtc(place.reviewed_at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</>}
                </p>
              )}
              <a href={osm} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                <ExternalLink className="h-3 w-3" />{t("arr.obs.map.osm")}
              </a>
            </section>

            <section>
              <h3 className="text-xs font-semibold text-muted-foreground">{t("arr.obs.map.pictures")}</h3>
              <Frames frames={place.frames} t={t} fit numbered caption={label(place)} />
            </section>

            <section>
              <h3 className="text-xs font-semibold text-muted-foreground">{t("arr.obs.allPasses", { n: place.passes })}</h3>
              {passes === null && <div className="mt-2"><PassesSkeleton /></div>}
              <div className="mt-2 space-y-2">
                {passes?.map((x) => (
                  <div key={x.id} className="rounded-lg border border-border p-2">
                    <p className="break-all text-xs font-medium">{x.video}</p>
                    <p className="text-xs text-muted-foreground">
                      {x.at && parseUtc(x.at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}
                      {x.start_s != null && x.end_s != null && <> · {t("arr.obs.videoTime", { a: fmtVideoTime(x.start_s), b: fmtVideoTime(x.end_s) })}</>}
                    </p>
                    <p className="text-xs">{facts(x.measures ?? {})}</p>
                    <Frames frames={x.frames} t={t} small caption={`${label(place)} · ${x.video}`} />
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="border-t border-border bg-card p-3">
            {canEdit ? (
              decided ? (
                <Button variant="outline" className="w-full gap-1.5" disabled={busy} onClick={() => onDecide(place, "candidate")}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}{t("arr.obs.map.reopen")}
                </Button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" className="gap-1.5" disabled={busy} onClick={() => onDecide(place, "rejected")}>
                    <X className="h-4 w-4" />{t("arr.obs.reject")}
                  </Button>
                  <Button className="gap-1.5" disabled={busy} onClick={() => onDecide(place, "confirmed")}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{t("arr.obs.confirm")}
                  </Button>
                </div>
              )
            ) : (
              <p className="text-center text-xs text-muted-foreground">{t("arr.obs.map.readOnly")}</p>
            )}
            <p className="mt-2 hidden text-center text-[11px] text-muted-foreground lg:block">{t("arr.obs.map.keys")}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Great-circle distance in metres. */
function metres(a: LatLon, b: LatLon): number {
  const r = Math.PI / 180
  const dLat = (b[0] - a[0]) * r
  const dLon = (b[1] - a[1]) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h))
}
