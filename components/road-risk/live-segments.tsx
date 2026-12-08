"use client"

/**
 * ARR segments on the live map: every analyst's segment of every route, coloured by its level (its own
 * annex 3 grid), in a card over the map — list, details, link to the ARR page — and plotting a new one
 * there: choose a computed route and direction, click its start and end on the route, name, save (the
 * same segments as the ARR Routes tab).
 */
import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Check, ChevronDown, ChevronUp, ExternalLink, Layers, Loader2, MapPin, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { ArrSegmentLayer } from "@/components/detection-map"
import { errorText } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  arrApi, endName, LEVEL_COLOURS, NO_LEVEL, type Analysis, type ArrRoute, type Direction, type LiveSegment, type SegmentIn,
} from "@/lib/road-risk-api"
import { EndInput, endIn, lineOf, placeAt, proposeLabel, snap, stopsKm, type DraftPoint } from "./segments"
import { LevelBadge } from "./section-grid"

type Plot = { routeId: string | null; direction: Direction; analysis: Analysis | null; loading: boolean; draft: DraftPoint[] }

export function useLiveSegments(enabled: boolean, canEdit: boolean) {
  const { t } = useI18n()
  const [segments, setSegments] = useState<LiveSegment[] | null>(null)
  const [show, setShow] = useState(true)
  const [expanded, setExpanded] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null)
  const [routes, setRoutes] = useState<ArrRoute[] | null>(null)
  const [plot, setPlot] = useState<Plot | null>(null)
  const [form, setForm] = useState<{ from: string; to: string; name: string | null } | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    if (!enabled) return
    arrApi.allSegments().then(setSegments).catch(() => setSegments([]))
  }, [enabled])
  useEffect(() => { load() }, [load])

  const line = useMemo(() => lineOf(plot?.analysis?.result ?? null), [plot?.analysis])
  const kms = useMemo(() => stopsKm(line, plot?.analysis?.result?.stops ?? []), [line, plot?.analysis])

  const select = (id: string) => {
    setExpanded(true)
    setOpenId(id)
    setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }))
  }
  const startPlot = () => {
    setExpanded(true)
    setOpenId(null)
    setForm(null)
    setPlot({ routeId: null, direction: "forward", analysis: null, loading: false, draft: [] })
    if (!routes) arrApi.routes().then(setRoutes).catch((e) => toast.error(errorText(t, e, "arr")))
  }
  const chooseRoute = (routeId: string, direction: Direction) => {
    setPlot({ routeId, direction, analysis: null, loading: true, draft: [] })
    arrApi.analysis(routeId, direction)
      .then((a) => setPlot((p) => p && p.routeId === routeId && p.direction === direction ? { ...p, analysis: a, loading: false } : p))
      .catch((e) => { toast.error(errorText(t, e, "arr")); setPlot((p) => p && { ...p, loading: false }) })
  }
  const pick = (lat: number, lon: number) => {
    if (!plot?.analysis?.result || plot.draft.length >= 2) return
    const hit = snap(line, lat, lon)
    if (!hit || hit[1] > 2000) { toast.error(t("arr.seg.offRouteClick")); return }
    const used = new Set<string>([...(plot.analysis.segments ?? []).flatMap((s) => [s.from.label ?? "", s.to.label ?? ""]), ...plot.draft.map((d) => d.label)])
    const res = plot.analysis.result
    const place = placeAt(res, res.stops ?? [], kms, hit[0], (name) => t("arr.seg.near", { name }))
    setPlot({ ...plot, draft: [...plot.draft, { km: hit[0], lat: hit[2], lon: hit[3], label: proposeLabel(hit[0], kms, used), place }] })
  }
  const save = async () => {
    if (!plot?.analysis || !plot.routeId || plot.draft.length !== 2 || !f) return
    const [a, b] = plot.draft
    const keep: SegmentIn[] = (plot.analysis.segments ?? []).map((s) => ({ id: s.id, name: s.name, note: s.note,
      from: endIn(s.from), to: endIn(s.to) }))
    setSaving(true)
    try {
      await arrApi.patch(plot.routeId, plot.direction, { segments: [...keep, {
        name: name.trim() || null, from: endIn(a, f!.from), to: endIn(b, f!.to) }] })
      toast.success(t("arr.saved"))
      setPlot(null)
      setForm(null)
      load()
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
    } finally {
      setSaving(false)
    }
  }

  const levelColour = (lv: number | null | undefined) => (lv ? LEVEL_COLOURS[lv] : NO_LEVEL)
  const layer: ArrSegmentLayer | null = !enabled ? null : {
    segments: (show ? segments ?? [] : []).map((s) => ({
      id: s.id, geometry: s.geometry ?? [], color: levelColour(s.score?.level),
      tooltip: `${s.name} · ${s.route_name}${s.score?.level ? ` · ${t("arr.live.level", { n: s.score.level })}` : ""}`,
      ends: [s.from, s.to].filter((e) => e.label).map((e) => ({ lat: e.lat, lon: e.lon, label: e.label! })),
    })),
    routeLine: plot?.analysis?.result ? line.map(([, la, lo]) => [la, lo] as [number, number]) : null,
    pending: plot?.draft ?? [],
    picking: !!plot?.analysis?.result && (plot?.draft.length ?? 0) < 2,
    focus,
  }

  const computed = (routes ?? []).filter((r) => r.analyses.forward || r.analyses.reverse)
  const ready = plot && plot.draft.length === 2
  const f = form ?? (ready ? { from: plot!.draft[0].place, to: plot!.draft[1].place, name: null } : null)
  const name = f && ready ? f.name ?? `${endName({ label: plot!.draft[0].label, place: f.from.trim() })} → ${endName({ label: plot!.draft[1].label, place: f.to.trim() })}` : ""

  const panel = !enabled ? null : (
    <div className="absolute left-14 top-3 z-[1000] w-[min(22rem,calc(100%-4.5rem))] rounded-xl border border-border bg-card/97 shadow-lg backdrop-blur">
      <div className="flex items-center gap-2 px-3 py-2">
        <Layers className="h-4 w-4 text-indigo-600" />
        <button type="button" className="flex-1 text-left text-sm font-semibold" onClick={() => setExpanded((x) => !x)}>
          {t("arr.live.title")} <span className="font-normal text-muted-foreground">({segments?.length ?? "…"})</span>
        </button>
        <Switch checked={show} onCheckedChange={setShow} aria-label={t("arr.live.show")} />
        <button type="button" onClick={() => setExpanded((x) => !x)} aria-label={t("arr.live.title")} className="text-muted-foreground">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {expanded && (
        <div className="max-h-[55vh] overflow-y-auto border-t border-border">
          {/* plotting a new segment */}
          {plot ? (
            <div className="space-y-2 bg-fuchsia-500/5 p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">{t("arr.live.plotTitle")}</p>
                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setPlot(null); setForm(null) }} aria-label={t("arr.cancel")}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="flex gap-2">
                <Select value={plot.routeId ?? ""} onValueChange={(v) => chooseRoute(v, plot.direction)}>
                  <SelectTrigger className="h-8 flex-1 text-xs"><SelectValue placeholder={routes ? t("arr.live.chooseRoute") : "…"} /></SelectTrigger>
                  <SelectContent>
                    {computed.map((r) => <SelectItem key={r.id} value={r.id} className="text-xs">{r.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={plot.direction} onValueChange={(v) => plot.routeId ? chooseRoute(plot.routeId, v as Direction) : setPlot({ ...plot, direction: v as Direction })}>
                  <SelectTrigger className="h-8 w-24 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="forward" className="text-xs">{t("arr.dir.forward")}</SelectItem>
                    <SelectItem value="reverse" className="text-xs">{t("arr.dir.reverse")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {routes && computed.length === 0 && <p className="text-xs text-muted-foreground">{t("arr.live.noComputed")}</p>}
              {plot.loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              {plot.analysis && !plot.analysis.result && <p className="text-xs text-muted-foreground">{t("arr.seg.computeFirst")}</p>}
              {plot.analysis?.result && !ready && (
                <p className="flex items-center gap-1.5 text-xs">
                  <MapPin className="h-3.5 w-3.5 text-fuchsia-600" />
                  {plot.draft.length === 0 ? t("arr.seg.pickStart") : t("arr.seg.pickEnd", { a: endName(plot.draft[0]), km: plot.draft[0].km.toFixed(1) })}
                </p>
              )}
              {ready && f && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px]">{t("arr.seg.from")} · PK {plot.draft[0].km.toFixed(1)}</Label>
                      <EndInput letter={plot.draft[0].label} value={f.from} onChange={(v) => setForm({ ...f, from: v })} />
                    </div>
                    <div>
                      <Label className="text-[11px]">{t("arr.seg.to")} · PK {plot.draft[1].km.toFixed(1)}</Label>
                      <EndInput letter={plot.draft[1].label} value={f.to} onChange={(v) => setForm({ ...f, to: v })} />
                    </div>
                  </div>
                  <div>
                    <Label className="text-[11px]">{t("arr.seg.name")}</Label>
                    <Input className="h-8" maxLength={120} value={name} onChange={(e) => setForm({ ...f, name: e.target.value })} />
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" className="h-8 gap-1" onClick={save} disabled={saving}>
                      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{t("arr.save")}
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8" onClick={() => { setPlot({ ...plot, draft: [] }); setForm(null) }}>{t("arr.live.again")}</Button>
                  </div>
                  {saving && <p className="text-[11px] text-muted-foreground">{t("arr.live.computing")}</p>}
                </div>
              )}
            </div>
          ) : canEdit && (
            <div className="p-3 pb-1">
              <Button size="sm" variant="outline" className="h-8 w-full gap-1" onClick={startPlot}>
                <Plus className="h-4 w-4" />{t("arr.live.plot")}
              </Button>
            </div>
          )}

          {/* every segment */}
          {segments && segments.length === 0 && !plot && <p className="px-3 py-3 text-xs text-muted-foreground">{t("arr.live.none")}</p>}
          <ul className="divide-y divide-border">
            {(segments ?? []).map((s) => {
              const open = s.id === openId
              const c = s.counts ?? {}
              return (
                <li key={`${s.route_id}-${s.direction}-${s.id}`}>
                  <button type="button" onClick={() => (open ? setOpenId(null) : select(s.id))}
                          className={cn("flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-muted/50", open && "bg-primary/5")}>
                    <span className="mt-1 h-3 w-3 shrink-0 rounded-full ring-2 ring-indigo-500/40" style={{ background: levelColour(s.score?.level) }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{s.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {s.route_name} · {t(`arr.dir.${s.direction}`)} · {s.length_km?.toFixed(1)} km
                      </span>
                    </span>
                    {s.score && <LevelBadge level={s.score.level} label={`${Math.round(s.score.pct * 100)} %`} />}
                  </button>
                  {open && (
                    <div className="space-y-2 px-3 pb-3 pl-8 text-xs">
                      <p className="tabular-nums text-muted-foreground">
                        {endName(s.from)} PK {s.from.km.toFixed(1)} → {endName(s.to)} PK {s.to.km.toFixed(1)}
                      </p>
                      <p className="text-muted-foreground">
                        {s.score?.method === "grid"
                          ? t("arr.seg.byGrid", { n: s.score.grid_filled ?? 0, total: s.score.grid_total ?? 0 })
                          : t("arr.seg.bySectionsOnly")}
                        {s.score?.provisional ? ` · ${t("arr.provisional")}` : ""}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {([["black_spots", "arr.seg.c.blackSpots"], ["potholes", "arr.seg.c.potholes"], ["accidents", "arr.seg.c.accidents"],
                           ["fleet_events", "arr.seg.c.fleetEvents"], ["sharp_bends", "arr.seg.c.sharpBends"], ["observed_bends", "arr.seg.c.observedBends"]] as const)
                          .filter(([k]) => (c[k] ?? 0) > 0)
                          .map(([k, label]) => <span key={k} className="rounded bg-muted px-1.5 py-0.5 tabular-nums">{t(label, { n: c[k] })}</span>)}
                      </div>
                      <Link href={`/road-risk?route=${s.route_id}&dir=${s.direction}&segment=${s.id}`}
                            className="inline-flex items-center gap-1 text-primary hover:underline">
                        <ExternalLink className="h-3 w-3" />{t("arr.live.open")}
                      </Link>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )

  return { layer, onSegment: select, onPick: pick, panel }
}
