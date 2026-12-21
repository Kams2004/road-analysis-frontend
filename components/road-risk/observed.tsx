"use client"

/**
 * Places observed on the journey videos (road analysis): dangerous bends, series of bends, bridges
 * right after a bend — each with its pictures (approach / middle / exit), start and end positions,
 * measurements over all passes; a person confirms or rejects it. A rejected place also removes the
 * map-only black spot of the same kind there. Also: run the analysis on all past videos, settings.
 */
import { PassesSkeleton, PlaceCardsSkeleton } from "./skeletons"
import { useCallback, useEffect, useState } from "react"
import { Check, ChevronDown, ChevronUp, Loader2, Map as MapIcon, MapPin, Play, RefreshCw, Settings2, X } from "lucide-react"
import { toast } from "sonner"
import { InfoTip } from "@/components/info-tip"
import { Button } from "@/components/ui/button"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { parseUtc } from "@/components/dashboard/types"
import { errorText } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { arrApi, type ObservedPlace, type Pass, type RoadAnalysisSettings } from "@/lib/road-risk-api"
import { Frames, fmtVideoTime } from "./observed-shared"
import { ObservedViewer } from "./observed-viewer"

type Page = { total: number; items: ObservedPlace[]; by_status: Record<string, number>; by_kind: Record<string, number> }

const ALL = "__all__"
const STATUS_TONE: Record<string, string> = {
  candidate: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  confirmed: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  rejected: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
}

export function Observed({ canEdit, canSettings }: { canEdit: boolean; canSettings: boolean }) {
  const { t, locale } = useI18n()
  const [kind, setKind] = useState(ALL)
  const [status, setStatus] = useState("candidate")
  const [data, setData] = useState<Page | null>(null)
  const [offset, setOffset] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [passes, setPasses] = useState<Record<string, Pass[]>>({})
  const [cfg, setCfg] = useState<RoadAnalysisSettings | null>(null)
  const [showCfg, setShowCfg] = useState(false)
  const [askRemeasure, setAskRemeasure] = useState(false)
  // map viewer: index in the current page; after a page change it opens on its first / last place
  const [viewIdx, setViewIdx] = useState<number | null>(null)
  const [pendingView, setPendingView] = useState<"first" | "last" | null>(null)
  const LIMIT = 20

  const load = useCallback((): Promise<Page | null> => arrApi.observed({
    kind: kind === ALL ? undefined : kind, status: status === ALL ? undefined : status, limit: LIMIT, offset,
  }).then((d) => { setData(d); return d }).catch((e) => { toast.error(errorText(t, e, "arr")); return null }), [kind, status, offset, t])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (canSettings) arrApi.roadSettings().then(setCfg).catch(() => undefined) }, [canSettings])

  const review = async (p: ObservedPlace, s: ObservedPlace["status"]) => {
    setBusy(p.id)
    try {
      await arrApi.patchObserved(p.id, { status: s })
      await load()
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
    } finally {
      setBusy(null)
    }
  }
  // ── map viewer ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!data) return
    if (pendingView) {
      setViewIdx(data.items.length ? (pendingView === "first" ? 0 : data.items.length - 1) : null)
      setPendingView(null)
    } else {
      setViewIdx((i) => (i == null ? i : data.items.length ? Math.min(i, data.items.length - 1) : null))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  const items = data?.items ?? []
  const viewed = viewIdx != null ? items[viewIdx] ?? null : null
  const hasNext = viewIdx != null && (viewIdx < items.length - 1 || offset + LIMIT < (data?.total ?? 0))
  const hasPrev = viewIdx != null && (viewIdx > 0 || offset > 0)
  const goNext = useCallback(() => {
    if (viewIdx == null) return
    if (viewIdx < items.length - 1) setViewIdx(viewIdx + 1)
    else if (offset + LIMIT < (data?.total ?? 0)) { setPendingView("first"); setOffset(offset + LIMIT) }
  }, [viewIdx, items.length, offset, data?.total])
  const goPrev = useCallback(() => {
    if (viewIdx == null) return
    if (viewIdx > 0) setViewIdx(viewIdx - 1)
    else if (offset > 0) { setPendingView("last"); setOffset(Math.max(0, offset - LIMIT)) }
  }, [viewIdx, offset])
  const selectById = useCallback((id: string) => {
    const i = items.findIndex((x) => x.id === id)
    if (i >= 0) setViewIdx(i)
  }, [items])

  /** A decision from the viewer: saved, then the next place to review is shown; the toast can undo it. */
  const decide = async (p: ObservedPlace, s: ObservedPlace["status"]) => {
    const before = p.status
    const at = viewIdx ?? 0
    setBusy(p.id)
    try {
      await arrApi.patchObserved(p.id, { status: s })
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
      setBusy(null)
      return
    }
    const fresh = await load()
    setBusy(null)
    toast.success(t("arr.obs.map.marked", { kind: label(p), status: t(`arr.obs.status.${s}`) }), {
      action: {
        label: t("arr.obs.map.undo"),
        onClick: async () => {
          try {
            await arrApi.patchObserved(p.id, { status: before })
            await load()
          } catch (e) {
            toast.error(errorText(t, e, "arr"))
          }
        },
      },
    })
    if (!fresh) return
    const n = fresh.items.length
    if (s === "candidate") {                      // reopened: stay on it when it is still listed
      const i = fresh.items.findIndex((x) => x.id === p.id)
      setViewIdx(i >= 0 ? i : n ? Math.min(at, n - 1) : null)
      return
    }
    if (fresh.items[at]?.id === p.id) {           // still listed (filter "all"): move on
      if (at < n - 1) setViewIdx(at + 1)
      else if (offset + LIMIT < fresh.total) { setPendingView("first"); setOffset(offset + LIMIT) }
      return
    }
    if (n) { setViewIdx(Math.min(at, n - 1)); return }   // left the list: the next one took its place
    if (fresh.total > 0 && offset > 0) { setPendingView("last"); setOffset(Math.max(0, offset - LIMIT)); return }
    setViewIdx(null)
    toast.info(t("arr.obs.map.done"))
  }

  /** Every video again, from its stored positions (no download): the improved detection, same pictures. */
  const remeasureAll = async () => {
    setAskRemeasure(false)
    setBusy("remeasure")
    try {
      const r = await arrApi.runAll(false, false)
      toast.success(t("arr.obs.remeasureDone", { n: r.queued }))
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
    } finally {
      setBusy(null)
    }
  }

  const runAll = async () => {
    setBusy("all")
    try {
      const r = await arrApi.runAll(true)
      toast.success(t("arr.obs.runAllDone", { n: r.queued, of: r.videos }))
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
    } finally {
      setBusy(null)
    }
  }
  const toggle = async (id: string) => {
    setOpen((o) => (o === id ? null : id))
    if (!passes[id]) arrApi.passes(id).then((p) => setPasses((x) => ({ ...x, [id]: p }))).catch(() => undefined)
  }
  const saveCfg = async (patch: Partial<RoadAnalysisSettings>) => {
    if (!cfg) return
    const next = { ...cfg, ...patch }
    setCfg(next)
    try {
      setCfg(await arrApi.saveRoadSettings(next))
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
    }
  }
  const label = (p: ObservedPlace) => {
    const st = p.stats ?? {}
    if (p.kind === "bend") return st.sharp ? "Virage dangereux et très aigu" : st.fast ? "Virage abordé à vitesse élevée" : t("arr.obs.one.bend")
    if (p.kind === "series") return "Succession de virages"
    return "Pont immédiatement à la sortie d'un virage"
  }
  const facts = (p: ObservedPlace | Pass, st: Record<string, any>) => {
    const out: string[] = []
    if (st.direction) out.push(t(`arr.obs.dir.${st.direction}`))
    if (st.deflection_deg) out.push(`${Math.round(st.deflection_deg)}°`)
    if (st.radius_m) out.push(t("arr.obs.radius", { r: Math.round(st.radius_m) }))
    if (st.bends) out.push(t("arr.obs.bends", { n: Math.round(st.bends) }))
    if (st.min_radius_m && !st.radius_m) out.push(t("arr.obs.minRadius", { r: Math.round(st.min_radius_m) }))
    if (st.gap_m != null) out.push(t("arr.obs.gap", { m: Math.round(st.gap_m) }))
    if (st.bend_radius_m) out.push(t("arr.obs.radius", { r: Math.round(st.bend_radius_m) }))
    if (st.entry_kmh != null) out.push(t("arr.obs.speed", { a: Math.round(st.entry_kmh), b: st.min_kmh != null ? Math.round(st.min_kmh) : "?" }))
    if (st.lateral_g) out.push(`${Number(st.lateral_g).toFixed(2)} g`)
    return out.join(" · ")
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl">
            <h2 className="flex items-center gap-1 text-sm font-semibold">{t("arr.obs.title")}<InfoTip>{t("arr.obs.intro")}</InfoTip></h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <Button size="sm" variant="outline" className="gap-1" disabled={busy === "all"} onClick={runAll} title={t("arr.obs.runAllHint")}>
                {busy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}{t("arr.obs.runAll")}
              </Button>
            )}
            {canEdit && (
              <Button size="sm" variant="outline" className="gap-1" disabled={busy === "remeasure"} onClick={() => setAskRemeasure(true)}
                      title={t("arr.obs.remeasureHint")}>
                {busy === "remeasure" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{t("arr.obs.remeasure")}
              </Button>
            )}
            {canSettings && cfg && (
              <Button size="sm" variant="ghost" className="gap-1" onClick={() => setShowCfg((x) => !x)}>
                <Settings2 className="h-4 w-4" />{t("arr.obs.settings")}
              </Button>
            )}
          </div>
        </div>
        {showCfg && cfg && (
          <div className="mt-3 grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2 lg:grid-cols-4">
            {(["enabled_by_default", "bends", "series", "bridge_after_bend", "views", "frames"] as const).map((k) => (
              <label key={k} className="flex items-center justify-between gap-2 text-sm">
                <span>{t(`arr.obs.cfg.${k}`)}</span>
                <Switch checked={!!cfg[k]} onCheckedChange={(v) => saveCfg({ [k]: v })} />
              </label>
            ))}
            <div className="flex items-center justify-between gap-2 text-sm">
              <Label htmlFor="view-km">{t("arr.obs.cfg.view_every_km")}</Label>
              <Input id="view-km" type="number" min={0.2} max={20} step={0.1} className="h-8 w-20" defaultValue={cfg.view_every_km}
                     onBlur={(e) => { const v = parseFloat(e.target.value); if (v >= 0.2 && v <= 20 && v !== cfg.view_every_km) saveCfg({ view_every_km: v }) }} />
            </div>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Select value={status} onValueChange={(v) => { setStatus(v); setOffset(0) }}>
            <SelectTrigger className="h-8 w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("arr.obs.allStatuses")}</SelectItem>
              {(["candidate", "confirmed", "rejected"] as const).map((s) => (
                <SelectItem key={s} value={s}>{t(`arr.obs.status.${s}`)} ({data?.by_status?.[s] ?? 0})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={kind} onValueChange={(v) => { setKind(v); setOffset(0) }}>
            <SelectTrigger className="h-8 w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("arr.obs.allKinds")}</SelectItem>
              {(["bend", "series", "bridge_after_bend"] as const).map((k) => (
                <SelectItem key={k} value={k}>{t(`arr.obs.kind.${k}`)} ({data?.by_kind?.[k] ?? 0})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">{data ? t("arr.obs.count", { n: data.total }) : ""}</span>
        </div>
      </section>

      {!data && <PlaceCardsSkeleton />}
      {data && data.items.length === 0 && (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("arr.obs.none")}</div>
      )}
      <div className="space-y-3">
        {data?.items.map((p) => (
          <article key={p.id} className="rounded-xl border border-border bg-card p-3 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{label(p)}</span>
                  <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", STATUS_TONE[p.status])}>{t(`arr.obs.status.${p.status}`)}</span>
                  <span className="text-xs text-muted-foreground">{t("arr.obs.passes", { n: p.passes, v: p.jobs })}</span>
                  {p.stats?.on_map === false && (
                    <span className="rounded bg-sky-500/10 px-1.5 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-300" title={t("arr.obs.map.offMapHint")}>
                      {t("arr.obs.map.offMap")}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs">{facts(p, p.stats ?? {})}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" />
                  <a className="hover:underline" target="_blank" rel="noreferrer"
                     href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=17/${p.lat}/${p.lon}`}>
                    {p.start[0].toFixed(5)}, {p.start[1].toFixed(5)} → {p.end[0].toFixed(5)}, {p.end[1].toFixed(5)}
                  </a>
                  {p.last_seen && <span>· {parseUtc(p.last_seen).toLocaleDateString(locale)}</span>}
                  {p.reviewed_by && <span>· {t("arr.obs.reviewedBy", { who: p.reviewed_by })}</span>}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" className="gap-1" onClick={() => setViewIdx(items.findIndex((x) => x.id === p.id))}>
                  <MapIcon className="h-4 w-4" />{t("arr.obs.viewMap")}
                </Button>
                {canEdit && (<>
                  <Button size="sm" variant={p.status === "confirmed" ? "default" : "outline"} className="gap-1"
                          disabled={busy === p.id} onClick={() => review(p, p.status === "confirmed" ? "candidate" : "confirmed")}>
                    <Check className="h-4 w-4" />{t("arr.obs.confirm")}
                  </Button>
                  <Button size="sm" variant={p.status === "rejected" ? "secondary" : "outline"} className="gap-1"
                          disabled={busy === p.id} onClick={() => review(p, p.status === "rejected" ? "candidate" : "rejected")}>
                    <X className="h-4 w-4" />{t("arr.obs.reject")}
                  </Button>
                </>)}
              </div>
            </div>
            <Frames frames={p.frames} t={t} caption={label(p)} />
            <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline" onClick={() => toggle(p.id)}>
              {open === p.id ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}{t("arr.obs.allPasses", { n: p.passes })}
            </button>
            {open === p.id && (
              <div className="mt-2 space-y-2">
                {!passes[p.id] && <PassesSkeleton />}
                {passes[p.id]?.map((x) => (
                  <div key={x.id} className="rounded-lg border border-border p-2">
                    <p className="text-xs">
                      <span className="font-medium">{x.video}</span>
                      {x.at && <> · {parseUtc(x.at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</>}
                      {x.start_s != null && x.end_s != null && <> · {t("arr.obs.videoTime", { a: fmtVideoTime(x.start_s), b: fmtVideoTime(x.end_s) })}</>}
                    </p>
                    <p className="text-xs text-muted-foreground">{facts(x, x.measures ?? {})}</p>
                    <Frames frames={x.frames} t={t} small caption={`${label(p)} · ${x.video}`} />
                  </div>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
      {data && data.total > LIMIT && (
        <div className="flex items-center justify-center gap-2">
          <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - LIMIT))}>‹</Button>
          <span className="text-xs text-muted-foreground">{offset + 1}–{Math.min(offset + LIMIT, data.total)} / {data.total}</span>
          <Button size="sm" variant="outline" disabled={offset + LIMIT >= data.total} onClick={() => setOffset((o) => o + LIMIT)}>›</Button>
        </div>
      )}
      <AlertDialog open={askRemeasure} onOpenChange={setAskRemeasure}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("arr.obs.remeasureTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("arr.obs.remeasureBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("arr.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={remeasureAll}>{t("arr.obs.remeasure")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {viewed && (
        <ObservedViewer
          place={viewed}
          items={items}
          position={offset + (viewIdx ?? 0) + 1}
          total={data?.total ?? 0}
          hasPrev={hasPrev}
          hasNext={hasNext}
          busy={busy === viewed.id}
          canEdit={canEdit}
          label={label}
          facts={(st) => facts(viewed, st)}
          onPrev={goPrev}
          onNext={goNext}
          onSelect={selectById}
          onDecide={decide}
          onClose={() => setViewIdx(null)}
        />
      )}
    </div>
  )
}
