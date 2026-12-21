"use client"

/**
 * Road risk assessment (ARR — TOTAL "Cahier des charges ARR" 2022, docs/Cahier De Charges ARR 2022.pdf).
 *
 *  Routes        the specification's routes (and the team's own): per direction, the analysis computed
 *                from the platform's data — homogeneous sections coloured by level on the map, black
 *                spots, the annex 3 grid of each section (automatic values + field survey), the route
 *                level (annex 4), the observation; road-book PDF / Excel.
 *  What we measure   each criterion and how it is filled today; potholes / degraded road roadmap;
 *                OpenStreetMap extract.
 *  Preliminary   §4 analysis of the entity (A / B / C).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import {
  AlertTriangle, ArrowLeftRight, FileSpreadsheet, FileText, Loader2, Pencil, Play, Plus, RefreshCw, Route, Search, Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { InfoTip } from "@/components/info-tip"
import { PageShell } from "@/components/dashboard/page-shell"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useAuth } from "@/components/auth-provider"
import { parseUtc } from "@/components/dashboard/types"
import { BlackSpots, SpotCard } from "@/components/road-risk/black-spots"
import { AnalysisSkeleton, FormSkeleton, MapSkeleton, RouteListSkeleton } from "@/components/road-risk/skeletons"
import { Coverage } from "@/components/road-risk/coverage"
import { Observed } from "@/components/road-risk/observed"
import { PreliminaryForm } from "@/components/road-risk/preliminary"
import { RouteBuilder } from "@/components/road-risk/route-builder"
import { SectionsTable } from "@/components/road-risk/sections-table"
import { LevelBadge, SectionGrid } from "@/components/road-risk/section-grid"
import { endIn, lineOf, placeAt, proposeLabel, Segments, snap, stopsKm, type DraftPoint } from "@/components/road-risk/segments"
import { errorText } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  arrApi, downloadRoadbook, endName, LEVEL_COLOURS, type Analysis, type ArrRoute, type Catalogue, type Direction, type ManualSpot,
  type RouteGeometry, type Section, type Segment, type SegmentIn, type Stop,
} from "@/lib/road-risk-api"

const ArrMap = dynamic(() => import("@/components/road-risk/arr-map"), {
  ssr: false,
  loading: () => <MapSkeleton />,
})

export default function RoadRiskPage() {
  return (
    <PageShell module="road_risk">
      <RoadRisk />
    </PageShell>
  )
}

function RoadRisk() {
  const { t, lang, locale } = useI18n()
  const { can } = useAuth()
  const canAdd = can("road_risk", "add")
  const canEdit = can("road_risk", "edit")
  const canDelete = can("road_risk", "delete")
  const [tab, setTab] = useState("routes")
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null)
  const [routes, setRoutes] = useState<ArrRoute[] | null>(null)
  const [query, setQuery] = useState("")
  const [routeId, setRouteId] = useState<string | null>(null)
  const [direction, setDirection] = useState<Direction>("forward")
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [loading, setLoading] = useState(false)
  const [computing, setComputing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [focusSpot, setFocusSpot] = useState<{ id: string; n: number } | null>(null)
  const [spotCard, setSpotCard] = useState<string | null>(null)          // a black spot clicked on the map
  const [listSpot, setListSpot] = useState<{ id: string; n: number } | null>(null)   // …shown in the list
  const [dialog, setDialog] = useState<{ open: boolean; route: ArrRoute | null }>({ open: false, route: null })
  const [toDelete, setToDelete] = useState<ArrRoute | null>(null)
  const [observation, setObservation] = useState<string | null>(null)
  const [cuts, setCuts] = useState<string>("")
  const [overview, setOverview] = useState<RouteGeometry[] | null>(null)
  const [segmentId, setSegmentId] = useState<string | null>(null)
  const [draft, setDraft] = useState<DraftPoint[] | null>(null)       // a segment being placed on the map
  const gridRef = useRef<HTMLDivElement>(null)
  const fail = useCallback((e: unknown) => toast.error(errorText(t, e, "arr")), [t])

  useEffect(() => {
    arrApi.catalogue(lang).then(setCatalogue).catch(fail)
  }, [lang, fail])
  const linkedSegment = useRef<string | null>(null)
  useEffect(() => {                                         // /road-risk?tab=observed (link from the Jobs page)
    const u = new URLSearchParams(window.location.search)
    const q = u.get("tab")
    if (q && ["routes", "observed", "coverage", "preliminary"].includes(q)) setTab(q)
    // /road-risk?route=…&dir=…&segment=… (link from the live map)
    if (u.get("route")) setRouteId(u.get("route"))
    if (u.get("dir") === "reverse") setDirection("reverse")
    linkedSegment.current = u.get("segment")
  }, [])

  const loadRoutes = useCallback(() => {
    arrApi.routesGeometry().then(setOverview).catch(() => undefined)       // the map: every route's road
    return arrApi.routes().then((r) => {
      setRoutes(r)
      setRouteId((cur) => cur ?? r[0]?.id ?? null)
    }).catch(fail)
  }, [fail])
  useEffect(() => { loadRoutes() }, [loadRoutes])

  useEffect(() => {
    if (!routeId) return
    let stale = false
    setLoading(true)
    setSelected(null)
    setSegmentId(null)
    setDraft(null)
    setSpotCard(null)
    arrApi.analysis(routeId, direction).then((a) => { if (!stale) setAnalysis(a) }).catch(fail).finally(() => !stale && setLoading(false))
    return () => { stale = true }
  }, [routeId, direction, fail])

  useEffect(() => {                                         // the segment asked for in the link, once loaded
    if (linkedSegment.current && analysis?.segments?.some((s) => s.id === linkedSegment.current)) {
      setSegmentId(linkedSegment.current)
      linkedSegment.current = null
    }
  }, [analysis])
  useEffect(() => {
    setObservation(null)
    setCuts(analysis?.cuts_km?.join(", ") ?? "")
  }, [analysis?.route.id, analysis?.direction, analysis?.computed_at, analysis?.cuts_km])

  const route = routes?.find((r) => r.id === routeId) ?? null
  const current = analysis?.route.id === routeId && analysis?.direction === direction
  const res = current ? analysis!.result : null
  const segments: Segment[] = current ? analysis!.segments ?? [] : []
  const routeLine = useMemo(() => lineOf(res), [res])
  const routeStops: Stop[] = res?.stops ?? (route ? (direction === "forward" ? route.stops : [...route.stops].reverse()) : [])
  const stopKms = useMemo(() => stopsKm(routeLine, routeStops), [routeLine, routeStops])

  const placeOf = (km: number) => placeAt(res, routeStops, stopKms, km, (name) => t("arr.seg.near", { name }))
  /** A click on the map while placing a segment: the nearest point of the route, with a proposed name. */
  const pick = (lat: number, lon: number) => {
    if (!draft || draft.length >= 2) return
    const hit = snap(routeLine, lat, lon)
    if (!hit || hit[1] > 2000) { toast.error(t("arr.seg.offRouteClick")); return }
    const used = new Set<string>([...segments.flatMap((s) => [s.from.label ?? "", s.to.label ?? ""]), ...draft.map((d) => d.label)])
    setDraft([...draft, { km: hit[0], lat: hit[2], lon: hit[3], label: proposeLabel(hit[0], stopKms, used), place: placeOf(hit[0]) }])
  }
  // a change of segments recomputes the analysis (each segment's own grid comes from it)
  const saveSegments = async (list: SegmentIn[]): Promise<boolean> => {
    if (!routeId) return false
    setComputing(true)
    try {
      const a = await arrApi.patch(routeId, direction, { segments: list })
      setAnalysis(a)
      setDraft(null)
      loadRoutes()
      toast.success(t("arr.saved"))
      return true
    } catch (e) {
      fail(e)
      setAnalysis((x) => (x ? { ...x } : x))                // redraw: a dragged end goes back
      return false
    } finally {
      setComputing(false)
    }
  }
  const asIn = (s: Segment): SegmentIn => ({ id: s.id, name: s.name, note: s.note, from: endIn(s.from), to: endIn(s.to) })
  /** An end dragged on the map: placed on the route again, the segment saved. */
  const moveEnd = (id: string, side: "from" | "to", lat: number, lon: number) => {
    const hit = snap(routeLine, lat, lon)
    if (!hit || hit[1] > 2000) {
      toast.error(t("arr.seg.offRouteClick"))
      setAnalysis((x) => (x ? { ...x } : x))
      return
    }
    setSegmentId(id)
    // the end moved: the place there (the one typed is kept when it was not the proposed one)
    saveSegments(segments.map((s) => {
      if (s.id !== id) return asIn(s)
      const typed = s[side].place && s[side].place !== placeOf(s[side].km)
      return { ...asIn(s), [side]: { label: s[side].label, place: typed ? s[side].place : placeOf(hit[0]), lat: hit[2], lon: hit[3] } }
    }))
  }
  /** "New segment": on a route not computed yet, it is computed first (segments are placed on its line). */
  const startDraft = async () => {
    setSegmentId(null)
    if (!res) await compute()
    setDraft([])
  }

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const out = new Map<string, ArrRoute[]>()
    ;(routes ?? []).filter((r) => !q || r.name.toLowerCase().includes(q) || (r.region ?? "").toLowerCase().includes(q))
      .forEach((r) => {
        const k = r.region || t("arr.region.other")
        out.set(k, [...(out.get(k) ?? []), r])
      })
    return [...out.entries()]
  }, [routes, query, t])

  const compute = async () => {
    if (!routeId) return
    setComputing(true)
    try {
      setAnalysis(await arrApi.compute(routeId, direction))
      loadRoutes()
    } catch (e) {
      fail(e)
    } finally {
      setComputing(false)
    }
  }

  const patch = async (body: Parameters<typeof arrApi.patch>[2], slow = false) => {
    if (!routeId) return
    slow ? setComputing(true) : setSaving(true)
    try {
      setAnalysis(await arrApi.patch(routeId, direction, body))
      if (slow || "values" in body) loadRoutes()
    } catch (e) {
      fail(e)
    } finally {
      slow ? setComputing(false) : setSaving(false)
    }
  }

  const saveRoute = async (v: { name: string; region: string | null; stops: Stop[]; notes: string | null }) => {
    setSaving(true)
    try {
      if (dialog.route) await arrApi.patchRoute(dialog.route.id, v)
      else {
        const r = await arrApi.addRoute(v)
        setRouteId(r.id)
      }
      setDialog({ open: false, route: null })
      await loadRoutes()
      toast.success(t("arr.saved"))
    } catch (e) {
      fail(e)
    } finally {
      setSaving(false)
    }
  }

  const removeRoute = async () => {
    if (!toDelete) return
    try {
      await arrApi.deleteRoute(toDelete.id)
      setToDelete(null)
      setRouteId(null)
      setAnalysis(null)
      await loadRoutes()
    } catch (e) {
      fail(e)
    }
  }

  // one road-book at a time: the button shows it is being made, then the share received
  const [fetching, setFetching] = useState<{ ext: "pdf" | "xlsx"; share: number | null } | null>(null)
  const download = async (ext: "pdf" | "xlsx") => {
    if (!routeId || fetching) return
    setFetching({ ext, share: null })
    try {
      await downloadRoadbook(routeId, direction, ext, (share) => setFetching({ ext, share }))
    } catch (e) {
      toast.error(String((e as Error)?.message ?? e))
    } finally {
      setFetching(null)
    }
  }
  const fileButton = (ext: "pdf" | "xlsx") => {
    const on = fetching?.ext === ext
    const Icon = ext === "pdf" ? FileText : FileSpreadsheet
    return (
      <Button size="sm" variant="outline" className="gap-1" onClick={() => download(ext)} disabled={!!fetching}
              aria-busy={on} title={on ? t("arr.fileMaking") : undefined}>
        {on ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
        {t(ext === "pdf" ? "arr.pdf" : "arr.xlsx")}
        {on && <span className="tabular-nums text-xs text-muted-foreground">
          {fetching!.share === null ? t("arr.fileMaking") : `${Math.round(fetching!.share * 100)} %`}
        </span>}
      </Button>
    )
  }
  const levelLabel = (lv: number | null) => (lv && catalogue ? catalogue.levels[String(lv)] : "")
  const sectionLabel = (s: Section) =>
    `${t("arr.map.section", { n: s.index, from: s.from_km.toFixed(1), to: s.to_km.toFixed(1) })}${s.level ? ` · ${s.level} ${levelLabel(s.level)}` : ""}`
  const sel = res?.sections.find((s) => s.index === selected) ?? null
  const visibleSpots = res?.black_spots.filter((s) => !s.hidden) ?? []
  const cardSpot = spotCard ? res?.black_spots.find((s) => s.id === spotCard) ?? null : null
  const cardSection = cardSpot ? res?.sections.find((x) => x.black_spots.includes(cardSpot.id))
    ?? res?.sections.find((x) => cardSpot.km >= x.from_km && cardSpot.km <= x.to_km) ?? null : null

  const selectSection = (i: number) => {
    setSelected(i)
    setTimeout(() => gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50)
  }

  return (
    <>
      <PageHeader title={t("arr.title")} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="routes">{t("arr.tab.routes")}</TabsTrigger>
          <TabsTrigger value="observed">{t("arr.tab.observed")}</TabsTrigger>
          <TabsTrigger value="coverage">{t("arr.tab.coverage")}</TabsTrigger>
          <TabsTrigger value="preliminary">{t("arr.tab.preliminary")}</TabsTrigger>
        </TabsList>

        <TabsContent value="routes" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
            {/* route list */}
            <aside className="rounded-xl border border-border bg-card shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
              <div className="space-y-2 border-b border-border p-3">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input className="h-9 pl-8" placeholder={t("arr.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                {canAdd && (
                  <Button size="sm" variant="outline" className="w-full gap-1" onClick={() => setDialog({ open: true, route: null })}>
                    <Plus className="h-4 w-4" />{t("arr.newRoute")}
                  </Button>
                )}
              </div>
              {!routes && <RouteListSkeleton />}
              {groups.map(([region, list]) => (
                <div key={region} className="py-1">
                  <div className="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{region}</div>
                  {list.map((r) => {
                    const sm = r.analyses.forward ?? r.analyses.reverse
                    return (
                      <button key={r.id} type="button" onClick={() => setRouteId(r.id)}
                              className={cn("flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-muted/60",
                                r.id === routeId && "bg-primary/10")}>
                        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ background: sm?.level ? LEVEL_COLOURS[sm.level] : "transparent", border: sm?.level ? undefined : "1px solid #94a3b8" }} />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm">{r.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {sm?.length_km ? `${Math.round(sm.length_km)} km · ${sm.black_spots ?? 0} PN` : t("arr.notComputed")}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              ))}
            </aside>

            {/* route detail */}
            <div className="min-w-0 space-y-4">
              {!route && routes && <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">{t("arr.selectRoute")}</div>}
              {/* the map: every route, the selected one by section level, the analyst's segments */}
              <div className="relative h-[420px] overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:h-[480px]">
                <ArrMap overview={overview} routeId={routeId} onRoute={(id) => { if (!draft) setRouteId(id) }}
                        sections={res?.sections ?? null} spots={res?.black_spots ?? []} stops={routeStops}
                        selected={selected} focusSpot={focusSpot} onSelect={selectSection} sectionLabel={sectionLabel}
                        segments={segments} selectedSegment={segmentId} onSegment={setSegmentId}
                        picking={!!draft && draft.length < 2} pending={draft ?? []} onPick={pick}
                        editable={canEdit && !computing && !saving} onMoveEnd={moveEnd} onSpot={setSpotCard}
                        labels={{ stop: (l, label) => `${l} · ${label}`, segment: (s) => `${s.name} · ${s.length_km?.toFixed(1) ?? "?"} km`,
                                  drag: t("arr.seg.dragHint"),
                                  spotGroup: (n, a, b) => t("arr.map.spotGroup", { n, a: a.toFixed(1), b: b.toFixed(1) }) }} />
                {cardSpot && (
                  <div className="absolute inset-x-2 bottom-2 z-[500] max-h-[70%] sm:inset-x-auto sm:bottom-auto sm:right-3 sm:top-3 sm:max-h-[calc(100%-1.5rem)] sm:w-80">
                    <SpotCard spot={cardSpot} number={cardSpot.hidden ? null : visibleSpots.findIndex((x) => x.id === cardSpot.id) + 1}
                              catalogue={catalogue} onClose={() => setSpotCard(null)}
                              section={cardSection ? { index: cardSection.index, from: cardSection.from_km, to: cardSection.to_km } : null}
                              onSection={(i) => { setSpotCard(null); selectSection(i) }}
                              onList={() => {
                                setListSpot((f) => ({ id: cardSpot.id, n: (f?.n ?? 0) + 1 }))
                                document.getElementById("arr-spots")?.scrollIntoView({ behavior: "smooth", block: "start" })
                              }} />
                  </div>
                )}
                {draft && draft.length < 2 && (
                  <div className="pointer-events-none absolute left-1/2 top-3 z-[400] -translate-x-1/2 rounded-full bg-fuchsia-700 px-3 py-1 text-xs font-medium text-white shadow">
                    {draft.length === 0 ? t("arr.seg.pickStart") : t("arr.seg.pickEnd", { a: endName(draft[0]), km: draft[0].km.toFixed(1) })}
                  </div>
                )}
              </div>

              {route && (
                <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold leading-snug">{route.name}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {(direction === "forward" ? route.stops : [...route.stops].reverse()).map((s) => s.label).join(" → ")}
                      </p>
                      {route.notes && <p className="mt-1 text-xs italic text-muted-foreground">{route.notes}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-md border border-border p-0.5">
                        {(["forward", "reverse"] as Direction[]).map((d) => (
                          <button key={d} type="button" onClick={() => setDirection(d)}
                                  className={cn("rounded px-2.5 py-1 text-xs font-medium", direction === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
                            {d === "reverse" && <ArrowLeftRight className="mr-1 inline h-3 w-3" />}{t(`arr.dir.${d}`)}
                          </button>
                        ))}
                      </div>
                      {canEdit && (
                        <Button size="sm" className="gap-1" onClick={compute} disabled={computing || loading} title={t("arr.computeHint")}>
                          {computing ? <Loader2 className="h-4 w-4 animate-spin" /> : res ? <RefreshCw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          {res ? t("arr.recompute") : t("arr.compute")}
                        </Button>
                      )}
                      {res && (
                        <>
                          {fileButton("pdf")}
                          {fileButton("xlsx")}
                        </>
                      )}
                      {canEdit && (
                        <Button size="icon" variant="ghost" onClick={() => setDialog({ open: true, route })} aria-label={t("arr.editRoute")} title={t("arr.editRoute")}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button size="icon" variant="ghost" onClick={() => setToDelete(route)} aria-label={t("arr.deleteRoute")} title={t("arr.deleteRoute")}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                  {analysis?.computed_at && res && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t("arr.computedAt", { date: parseUtc(analysis.computed_at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) })}
                      {analysis.updated_by ? ` ${t("arr.by", { who: analysis.updated_by })}` : ""}
                    </p>
                  )}
                </section>
              )}

              {route && (loading || computing) && !res && <AnalysisSkeleton label={computing ? t("arr.computing") : null} />}

              {route && !loading && !computing && !res && (
                <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
                  <Route className="mx-auto h-8 w-8 text-muted-foreground" />
                  <h3 className="mt-2 font-semibold">{t("arr.empty.title")}</h3>
                  <p className="mx-auto mt-1 max-w-xl text-sm text-muted-foreground">{t("arr.empty.body")}</p>
                  {canEdit && (
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button className="gap-1" onClick={compute}><Play className="h-4 w-4" />{t("arr.compute")}</Button>
                      <Button variant="outline" className="gap-1" onClick={startDraft} title={t("arr.seg.computedOnNew")}>
                        <Plus className="h-4 w-4" />{t("arr.seg.new")}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {res && catalogue && (
                <div className={cn("space-y-4", computing && "pointer-events-none opacity-60")}>
                  {/* KPIs */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                    <Kpi label={t("arr.kpi.length")} value={`${Math.round(res.length_km)} km`} />
                    <Kpi label={t("arr.kpi.level")} value={
                      <LevelBadge level={res.route_score.level} label={`${(res.route_score.pct * 100).toFixed(0)} %`} />
                    } sub={res.route_score.provisional ? t("arr.provisional") : levelLabel(res.route_score.level)} />
                    <Kpi label={t("arr.kpi.sections")} value={res.sections.length} />
                    <Kpi label={t("arr.kpi.spots")} value={visibleSpots.length} />
                    <Kpi label={t("arr.kpi.bridges")} value={res.bridges.length} />
                    <Kpi label={t("arr.kpi.filmed")} value={`${Math.round(res.data.filmed_km)} km`}
                         sub={`${Math.round((res.data.filmed_km / Math.max(res.length_km, 1)) * 100)} %`} />
                  </div>
                  {res.route_score.provisional && (
                    <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="h-4 w-4 shrink-0" />{t("arr.provisionalHint")}
                    </div>
                  )}

                  {/* the analyst's segments (full width: their details need room), then the black spots */}
                  <div className="space-y-4">
                    <Segments segments={segments} res={res} catalogue={catalogue} canEdit={canEdit} saving={saving || computing}
                              selectedId={segmentId} onSelect={setSegmentId}
                              draft={draft} onStartDraft={startDraft} onCancelDraft={() => setDraft(null)}
                              onSave={saveSegments} placeOf={placeOf}
                              onGridChange={(key, crit, v) => patch({ values: { [key]: { [crit]: v } } })}
                              onOpenSection={selectSection}
                              fleetTypeLabel={(k) => { const v = t(`dash.hist.type.${k}`); return v === `dash.hist.type.${k}` ? k : v }} />
                    <section id="arr-spots" className="flex max-h-[520px] scroll-mt-4 flex-col rounded-xl border border-border bg-card shadow-sm">
                      <h3 className="border-b border-border px-4 py-2.5 text-sm font-semibold">{t("arr.spots")} ({visibleSpots.length})</h3>
                      <div className="overflow-y-auto p-3">
                        <BlackSpots spots={res.black_spots} manual={analysis?.manual_spots ?? []} catalogue={catalogue}
                                    canEdit={canEdit} saving={saving || computing} lengthKm={res.length_km}
                                    onFocus={(id) => { setFocusSpot((f) => ({ id, n: (f?.n ?? 0) + 1 })); setSpotCard(id) }}
                                    highlight={listSpot}
                                    onNote={(id, v) => patch({ spot_notes: { [id]: v } })}
                                    onManual={(list: ManualSpot[]) => patch({ manual_spots: list }, true)} />
                      </div>
                    </section>
                  </div>

                  {/* sections */}
                  <SectionsTable sections={res.sections} selected={selected} onSelect={selectSection}
                                 spotCount={(s) => s.black_spots.filter((id) => visibleSpots.some((v) => v.id === id)).length}
                                 badge={res.data.manual_sections && <span className="ml-2 text-xs font-normal text-primary">{t("arr.cutsManual")}</span>}
                                 tools={canEdit && (
                                   <div className="flex flex-wrap items-end gap-2">
                                     <div>
                                       <label className="text-xs text-muted-foreground" htmlFor="arr-cuts">{t("arr.cuts")}</label>
                                       <Input id="arr-cuts" className="h-8 w-64" value={cuts} onChange={(e) => setCuts(e.target.value)} placeholder="12.5, 40, 77" title={t("arr.cutsHint")} />
                                     </div>
                                     <Button size="sm" variant="outline" disabled={computing}
                                             onClick={() => {
                                               const list = cuts.split(/[;,\s]+/).map((x) => parseFloat(x.replace(",", "."))).filter((x) => Number.isFinite(x) && x > 0)
                                               patch({ cuts_km: list.length ? list : null }, true)
                                             }}>{t("arr.applyCuts")}</Button>
                                     {res.data.manual_sections && (
                                       <Button size="sm" variant="ghost" disabled={computing} onClick={() => patch({ cuts_km: null }, true)}>{t("arr.resetCuts")}</Button>
                                     )}
                                   </div>
                                 )} />

                  <div ref={gridRef}>
                    {sel && (
                      <SectionGrid section={sel} catalogue={catalogue} canEdit={canEdit} saving={saving || computing}
                                   onClose={() => setSelected(null)}
                                   onChange={(crit, v) => patch({ values: { [sel.key]: { [crit]: v } } })} />
                    )}
                  </div>

                  {/* observation */}
                  <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
                    <h3 className="flex items-center gap-1 text-sm font-semibold">{t("arr.observation")}<InfoTip>{t("arr.observationHint")}</InfoTip></h3>
                    <Textarea className="mt-2" rows={4} disabled={!canEdit || saving}
                              value={observation ?? analysis?.observation ?? res.observation}
                              onChange={(e) => setObservation(e.target.value)} />
                    {canEdit && (
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" disabled={saving || observation === null}
                                onClick={() => patch({ observation: observation?.trim() || null }).then(() => setObservation(null))}>
                          {t("arr.save")}
                        </Button>
                        {analysis?.observation && (
                          <Button size="sm" variant="ghost" disabled={saving}
                                  onClick={() => patch({ observation: null }).then(() => setObservation(null))}>{t("arr.useDraft")}</Button>
                        )}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="observed" className="mt-4">
          <Observed canEdit={canEdit} canSettings={can("settings", "edit")} />
        </TabsContent>

        <TabsContent value="coverage" className="mt-4">
          {catalogue ? (
            <Coverage catalogue={catalogue} canRefresh={can("settings", "edit")}
                      onOsm={(osm) => setCatalogue((c) => c ? { ...c, osm } : c)} />
          ) : <FormSkeleton rows={8} />}
        </TabsContent>

        <TabsContent value="preliminary" className="mt-4">
          {catalogue ? <PreliminaryForm catalogue={catalogue} canEdit={canEdit} /> : <FormSkeleton rows={8} />}
        </TabsContent>
      </Tabs>

      <RouteBuilder open={dialog.open} route={dialog.route} saving={saving}
                    regions={[...new Set((routes ?? []).map((r) => r.region).filter((x): x is string => !!x))].sort()}
                   onClose={() => setDialog({ open: false, route: null })} onSave={saveRoute} />

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("arr.deleteRoute")}</AlertDialogTitle>
            <AlertDialogDescription>{t("arr.deleteConfirm", { name: toDelete?.name ?? "" })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("arr.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={removeRoute} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{t("arr.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function Kpi({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2.5 shadow-sm">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  )
}
