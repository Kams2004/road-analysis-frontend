"use client"

/**
 * Black spots (points noirs) of the analysis, numbered as in the road-book: PK, observation, data
 * types concerned, what they were found from, the closest dashcam picture; the analyst can add a
 * note, hide a spot from the road-book, or add their own (e.g. "Sommet de côte sans visibilité").
 */
import { useEffect, useRef, useState } from "react"
import { Eye, EyeOff, Gauge, List, Loader2, Map as MapIcon, MapPin, Megaphone, Plus, ShieldCheck, Trash2, UserPen, Video, X, ZoomIn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { resolveMinioUrl } from "@/lib/api"
import { openLightbox, type LightboxItem } from "@/components/image-lightbox"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { BlackSpot, Catalogue, ManualSpot } from "@/lib/road-risk-api"

/** Where a spot comes from, besides the map and the videos. */
const OTHER_SOURCE: Record<string, { icon: typeof MapIcon; tone: string }> = {
  detections: { icon: ShieldCheck, tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  fleet: { icon: Gauge, tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  report: { icon: Megaphone, tone: "bg-rose-500/10 text-rose-700 dark:text-rose-300" },
}

type T = (key: string, vars?: Record<string, string | number>) => string

/** The spot's pictures for the in-app viewer (approach / middle / exit for a place seen on video). */
export function spotPictures(s: BlackSpot, t: T): LightboxItem[] {
  const caption = `PK ${s.km.toFixed(1)} · ${s.label}`
  const frames = (s.frames ?? []).filter((f) => f.url)
  if (frames.length) return frames.map((f) => ({ src: resolveMinioUrl(f.url), title: t(`arr.obs.role.${f.role}`), subtitle: caption }))
  const img = s.photo?.image_url ? resolveMinioUrl(s.photo.image_url) : null
  return img ? [{ src: img, title: caption, subtitle: t("arr.spot.photo", { m: s.photo?.distance_m ?? 0 }) }] : []
}

/** Where a spot comes from: validated detections, fleet, report, map, video (a merged spot has several). */
function SpotSources({ s }: { s: BlackSpot }) {
  const { t } = useI18n()
  // older analyses: `source` only
  const srcs = s.sources?.length ? s.sources : s.source === "video+map" ? ["video", "map"] : [s.source ?? "map"]
  return (
    <>
      {!s.manual && srcs.filter((x) => x in OTHER_SOURCE).map((x) => {
        const { icon: Icon, tone } = OTHER_SOURCE[x]
        return (
          <span key={x} className={cn("inline-flex items-center gap-1 rounded px-1.5 text-[11px] font-medium", tone)}
                title={t(`arr.spot.src.${x}Hint`)}>
            <Icon className="h-3 w-3" />{t(`arr.spot.src.${x}`)}
          </span>
        )
      })}
      {srcs.includes("map") && !s.manual && (
        <span className="inline-flex items-center gap-1 rounded bg-sky-500/10 px-1.5 text-[11px] font-medium text-sky-700 dark:text-sky-300"
              title={t("arr.spot.mapHint")}>
          <MapIcon className="h-3 w-3" />{t("arr.spot.fromMap")}
        </span>
      )}
      {s.source?.startsWith("video") && (
        <span className="inline-flex items-center gap-1 rounded bg-indigo-500/10 px-1.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
          <Video className="h-3 w-3" />{t("arr.spot.video", { n: s.passes ?? 0 })}
          {s.status && s.status !== "candidate" ? ` · ${t(`arr.obs.status.${s.status}`)}` : ""}
        </span>
      )}
    </>
  )
}

/**
 * A black spot's details over the map (a click on its marker): number, PK, what it is, where it comes
 * from, categories, evidence, the analyst's note, its pictures (the in-app viewer) and its section.
 */
export function SpotCard({ spot: s, number, catalogue, section, onClose, onList, onSection }: {
  spot: BlackSpot
  number: number | null
  catalogue: Catalogue | null
  section: { index: number; from: number; to: number } | null
  onClose: () => void
  onList: () => void
  onSection?: (index: number) => void
}) {
  const { t } = useI18n()
  const pics = spotPictures(s, t)
  const catLabel = (k: string) => catalogue?.categories.find((c) => c.key === k)?.label ?? k
  return (
    <div className="flex max-h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
      <div className="flex items-start gap-2.5 border-b border-border p-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background">
          {number ?? "–"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tabular-nums text-muted-foreground">PK {s.km.toFixed(1)}
            {section && <> · {t("arr.spot.card.section", { n: section.index })}</>}</p>
          <p className="text-sm font-semibold leading-snug">{s.label}</p>
        </div>
        <Button variant="ghost" size="icon" className="-mr-1 -mt-1 h-7 w-7 shrink-0" onClick={onClose} aria-label={t("arr.cancel")}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="space-y-2.5 overflow-y-auto p-3">
        {pics.length > 0 && (
          <button type="button" onClick={() => openLightbox(pics, 0)} aria-label={t("arr.spot.openPhoto")}
                  className="group relative block w-full overflow-hidden rounded-lg bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pics[0].src ?? ""} alt="" className="aspect-video w-full object-cover" loading="lazy" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100">
              <ZoomIn className="h-5 w-5" />
            </span>
            {pics.length > 1 && (
              <span className="absolute bottom-1.5 right-1.5 rounded bg-black/65 px-1.5 text-[11px] font-medium text-white">
                {t("arr.spot.card.pictures", { n: pics.length })}
              </span>
            )}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-1">
          {s.manual && <span className="inline-flex items-center gap-1 text-xs text-primary"><UserPen className="h-3 w-3" />{t("arr.spot.manual")}</span>}
          {s.hidden && <span className="text-xs italic text-muted-foreground">{t("arr.spot.hidden")}</span>}
          <SpotSources s={s} />
        </div>
        {s.interval && (
          <p className="text-xs text-muted-foreground">
            {t("arr.spot.interval", { a: s.interval.from_km.toFixed(2), b: s.interval.to_km.toFixed(2) })}
          </p>
        )}
        {s.categories.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {s.categories.map((c) => (
              <span key={c} className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{catLabel(c)}</span>
            ))}
          </div>
        )}
        {s.evidence.length > 0 && (
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {s.evidence.map((e, i) => <li key={i}>· {e}</li>)}
          </ul>
        )}
        {s.note && <p className="rounded-md bg-muted/60 px-2 py-1.5 text-xs italic">{s.note}</p>}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-border p-2.5">
        <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={onList}>
          <List className="h-3.5 w-3.5" />{t("arr.spot.card.inList")}
        </Button>
        {section && onSection && (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => onSection(section.index)}>
            {t("arr.spot.card.openSection", { n: section.index })}
          </Button>
        )}
      </div>
    </div>
  )
}

export function BlackSpots({ spots, manual, catalogue, canEdit, saving, lengthKm, onFocus, onNote, onManual, highlight }: {
  spots: BlackSpot[]
  manual: ManualSpot[]
  catalogue: Catalogue
  canEdit: boolean
  saving: boolean
  lengthKm: number
  onFocus: (id: string) => void
  onNote: (id: string, v: { note?: string | null; hidden?: boolean }) => void | Promise<void>
  onManual: (list: ManualSpot[]) => void
  /** A spot to bring into view and mark (picked on the map): { id, n } changes on every pick. */
  highlight?: { id: string; n: number } | null
}) {
  const { t } = useI18n()
  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (!highlight) return
    listRef.current?.querySelector<HTMLElement>(`[data-spot="${CSS.escape(highlight.id)}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [highlight])
  const [showHidden, setShowHidden] = useState(false)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)     // the spot being hidden / shown
  const toggle = async (s: BlackSpot) => {
    setBusy(s.id)
    try { await onNote(s.id, { note: s.note, hidden: !s.hidden }) } finally { setBusy(null) }
  }
  const pictures = (s: BlackSpot) => spotPictures(s, t)
  const [km, setKm] = useState("")
  const [label, setLabel] = useState("")
  const [cats, setCats] = useState<string[]>(["infrastructure"])
  const hidden = spots.filter((s) => s.hidden).length
  const catLabel = (k: string) => catalogue.categories.find((c) => c.key === k)?.label ?? k
  let n = 0

  const add = () => {
    const v = parseFloat(km.replace(",", "."))
    if (!Number.isFinite(v) || v < 0 || v > lengthKm || !label.trim()) return
    onManual([...manual, { km: v, label: label.trim(), categories: cats }])
    setAdding(false)
    setKm("")
    setLabel("")
  }

  return (
    <div className="space-y-2">
      {spots.length === 0 && <p className="text-sm text-muted-foreground">{t("arr.spot.none")}</p>}
      {hidden > 0 && (
        <button type="button" className="text-xs text-primary hover:underline" onClick={() => setShowHidden((x) => !x)}>
          {t("arr.spot.showHidden", { n: hidden })}
        </button>
      )}
      <ol ref={listRef} className="space-y-2">
        {spots.map((s) => {
          if (!s.hidden) n += 1
          if (s.hidden && !showHidden) return null
          const img = s.photo?.image_url ? resolveMinioUrl(s.photo.image_url) : null
          return (
            <li key={s.id} data-spot={s.id} className={cn("flex gap-3 rounded-lg border border-border p-2.5 transition-colors", s.hidden && "opacity-50",
              highlight?.id === s.id && "border-primary bg-primary/5 ring-1 ring-primary/40")}>
              <button type="button" onClick={() => onFocus(s.id)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background"
                      title="Map">
                {s.hidden ? "–" : n}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground">PK {s.km.toFixed(1)}</span>
                  <span className="text-sm font-medium">{s.label}</span>
                  {s.manual && <span className="inline-flex items-center gap-1 text-xs text-primary"><UserPen className="h-3 w-3" />{t("arr.spot.manual")}</span>}
                  {s.hidden && <span className="text-xs italic text-muted-foreground">{t("arr.spot.hidden")}</span>}
                  <SpotSources s={s} />
                </div>
                {s.interval && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t("arr.spot.interval", { a: s.interval.from_km.toFixed(2), b: s.interval.to_km.toFixed(2) })}
                  </p>
                )}
                <div className="mt-1 flex flex-wrap gap-1">
                  {s.categories.map((c) => (
                    <span key={c} className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{catLabel(c)}</span>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{s.evidence.join(" · ")}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Input className="h-7 max-w-md text-xs" placeholder={t("arr.spot.note")} disabled={!canEdit || saving}
                         value={notes[s.id] ?? s.note ?? ""}
                         onChange={(e) => setNotes((x) => ({ ...x, [s.id]: e.target.value }))}
                         onBlur={() => {
                           if (notes[s.id] === undefined || (notes[s.id].trim() || null) === (s.note ?? null)) return
                           onNote(s.id, { note: notes[s.id].trim() || null, hidden: s.hidden })
                         }} />
                  {canEdit && !s.manual && (
                    <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" disabled={saving || busy !== null}
                            onClick={() => toggle(s)}>
                      {busy === s.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : s.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {busy === s.id ? t("arr.spot.saving") : s.hidden ? t("arr.spot.show") : t("arr.spot.hide")}
                    </Button>
                  )}
                  {canEdit && s.manual && (
                    <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs text-destructive" disabled={saving}
                            onClick={() => onManual(manual.filter((m) => (m.id ?? "") !== s.id))}>
                      <Trash2 className="h-3.5 w-3.5" />{t("arr.spot.remove")}
                    </Button>
                  )}
                </div>
              </div>
              {img && (
                <button type="button" onClick={() => openLightbox(pictures(s), 0)}
                        className="group relative hidden shrink-0 overflow-hidden rounded sm:block"
                        title={t("arr.spot.photo", { m: s.photo?.distance_m ?? 0 })} aria-label={t("arr.spot.openPhoto")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img} alt="" className="h-20 w-32 object-cover" loading="lazy" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100">
                    <ZoomIn className="h-4 w-4" />
                  </span>
                  {(s.frames?.length ?? 0) > 1 && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[10px] font-medium text-white">{s.frames!.length}</span>
                  )}
                </button>
              )}
              {!img && <MapPin className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />}
            </li>
          )
        })}
      </ol>
      {canEdit && !adding && (
        <Button variant="outline" size="sm" className="gap-1" onClick={() => setAdding(true)} disabled={saving}>
          <Plus className="h-4 w-4" />{t("arr.spot.add")}
        </Button>
      )}
      {canEdit && adding && (
        <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
          <div className="flex flex-wrap gap-2">
            <Input className="h-8 w-24" placeholder={t("arr.spot.km")} value={km} onChange={(e) => setKm(e.target.value)} inputMode="decimal" />
            <Input className="h-8 min-w-[16rem] flex-1" placeholder={t("arr.spot.labelPh")} value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-3">
            {catalogue.categories.map((c) => (
              <label key={c.key} className="flex items-center gap-1.5 text-xs">
                <Checkbox checked={cats.includes(c.key)}
                          onCheckedChange={(on) => setCats((x) => on ? [...x, c.key] : x.filter((k) => k !== c.key))} />
                {c.label}
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={add} disabled={saving}>{t("arr.save")}</Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>{t("arr.cancel")}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
