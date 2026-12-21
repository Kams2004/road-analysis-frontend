"use client"

/**
 * Risk history & trends — one screen for what used to be two (Historical risk, Module 4, and
 * Exception patterns, Module 9): both read the same store of driving events. Three tabs:
 *   Map     where — the risk score of each grid cell, or where the exceptions concentrate
 *   Trends  what and when — over time, weekday × hour, by type, severity and one breakdown
 *   Route   the historical risk along a planned route
 * The two rights stay separate: `historical` opens the risk scores and the route, `driver_behaviour`
 * the exception statistics; a user with one of them sees that half only. Anonymous throughout.
 * The tab, the map layer and a place filter live in the address (?tab=&layer=&lat=&lon=&r=&name=).
 */
import { Suspense, useCallback, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Info, Loader2, RotateCcw } from "lucide-react"
import { PageShell } from "@/components/dashboard/page-shell"
import { PageHeader } from "@/components/page-header"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { LatLon } from "@/components/analytics-cell-map"
import {
  CountryPicker, DataCompleteness, PeriodPicker, PlaceChip, SeverityPicker, SourcePicker, placeFromParams, useDates,
} from "@/components/exception-patterns/shared"
import { useRiskData, useXpData } from "@/components/risk-history/data"
import { MapTab, type Layer, type PlaceTarget } from "@/components/risk-history/map-tab"
import { TrendsTab } from "@/components/risk-history/trends-tab"
import { RouteTab } from "@/components/risk-history/route-tab"
import { RiskHistorySkeleton } from "@/components/risk-history/skeletons"
import { typeColor } from "@/components/risk-history/parts"
import { EXCEPTION_TYPES, type ExceptionType, type PatternFilters, type Period, type Severity } from "@/lib/exception-patterns-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type Tab = "map" | "trends" | "route"

export default function HistoricalPage() {
  return (
    <PageShell module={["historical", "driver_behaviour"]}>
      <Suspense fallback={<RiskHistorySkeleton />}>
        <RiskHistory />
      </Suspense>
    </PageShell>
  )
}

function parseTypes(raw: string | null): ExceptionType[] {
  const out = (raw ?? "").split(",").map((s) => s.trim().toUpperCase())
    .filter((s): s is ExceptionType => (EXCEPTION_TYPES as readonly string[]).includes(s))
  return out.length ? out : [...EXCEPTION_TYPES]
}

function RiskHistory() {
  const { t } = useI18n()
  const { can } = useAuth()
  const router = useRouter()
  const sp = useSearchParams()
  const { date } = useDates()
  const canRisk = can("historical"), canXp = can("driver_behaviour")

  const tabs = useMemo<Tab[]>(() => ["map", "trends", ...(canRisk ? ["route" as const] : [])], [canRisk])
  const layers = useMemo<Layer[]>(() => [...(canRisk ? ["risk" as const] : []), ...(canXp ? ["xp" as const] : [])], [canRisk, canXp])
  const tab = tabs.find((x) => x === sp.get("tab")) ?? "map"
  const layer = layers.find((x) => x === sp.get("layer")) ?? layers[0] ?? "risk"

  /** Changes address parameters in place (null removes one): tab, layer and the place filter. */
  const setParams = useCallback((changes: Record<string, string | null>) => {
    const q = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(changes)) { if (v == null) q.delete(k); else q.set(k, v) }
    router.replace(`/historical${q.size ? `?${q}` : ""}`, { scroll: false })
  }, [router, sp])

  const [period, setPeriod] = useState<Period>((sp.get("period") as Period) || "all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [country, setCountry] = useState(sp.get("country") ?? "")
  const [source, setSource] = useState(sp.get("source") ?? "")
  const [severity, setSeverity] = useState<Severity | "">("")
  const [types, setTypes] = useState<ExceptionType[]>(() => parseTypes(sp.get("types")))

  // ?lat=…&lon=…&r=… — every figure of the Map and Trends tabs is limited to that place.
  const place = useMemo(() => placeFromParams(sp), [sp])
  const center = useMemo<LatLon | null>(() => (place ? [place.lat, place.lon] : null), [place])

  const riskFilters = useMemo<PatternFilters>(() => ({
    period, date_from: dateFrom || null, date_to: dateTo || null, country: country || null, bbox: place?.bbox ?? null,
  }), [period, dateFrom, dateTo, country, place])
  const xpFilters = useMemo<PatternFilters>(() => ({
    ...riskFilters, types, source: source || null, severity: severity || null,
  }), [riskFilters, types, source, severity])

  // Which half the tab on screen needs: the other one is not asked for until it is shown.
  const xpView = canXp && (tab === "trends" || (tab === "map" && layer === "xp"))
  const riskView = canRisk && ((tab === "map" && layer === "risk") || (tab === "trends" && !canXp))
  const risk = useRiskData(riskFilters, riskView)
  const xp = useXpData(xpFilters, xpView)

  /** The view on screen has no figures yet (later changes of filter keep the previous ones). */
  const pending = (riskView && !risk.data && !risk.error) || (xpView && !xp.data && !xp.error)

  const filtered = tab === "map" || tab === "trends"
  const loading = (riskView && risk.loading) || (xpView && xp.loading)
  const error = (riskView && risk.error) || (xpView && xp.error) || null
  const changed = period !== "all" || !!dateFrom || !!dateTo || !!country || !!source || !!severity || types.length < EXCEPTION_TYPES.length

  const toggleType = (tp: ExceptionType) =>
    setTypes((cur) => {
      if (cur.length === EXCEPTION_TYPES.length) return [tp]
      const next = cur.includes(tp) ? cur.filter((x) => x !== tp) : [...cur, tp]
      return next.length ? EXCEPTION_TYPES.filter((x) => next.includes(x)) : [...EXCEPTION_TYPES]
    })
  const onlyType = (tp: ExceptionType) => setTypes((cur) => (cur.length === 1 && cur[0] === tp ? [...EXCEPTION_TYPES] : [tp]))
  const reset = () => {
    setPeriod("all"); setDateFrom(""); setDateTo(""); setCountry(""); setSource(""); setSeverity(""); setTypes([...EXCEPTION_TYPES])
  }

  const placeHref = useCallback((to: "trends" | "risk", p: PlaceTarget) => {
    const q = new URLSearchParams(to === "trends" ? { tab: "trends" } : { tab: "map", layer: "risk" })
    q.set("lat", p.lat.toFixed(5)); q.set("lon", p.lon.toFixed(5)); q.set("r", String(p.r))
    if (p.name) q.set("name", p.name)
    return `/historical?${q}`
  }, [])

  const xo = xpView ? xp.data?.overview : null
  const empty = !loading && (xpView ? xp.data?.overview.total_events === 0 : riskView ? risk.data?.overview.total_events === 0 : false)

  return (
    <>
      <PageHeader title={t("rh.title")} />

      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v === "map" ? null : v })} className="gap-4">
        <TabsList className="h-10 max-w-full justify-start overflow-x-auto">
          {tabs.map((k) => <TabsTrigger key={k} value={k} className="flex-none px-4">{t(`rh.tab.${k}`)}</TabsTrigger>)}
        </TabsList>

        {filtered && (
          <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-end gap-3">
              <PeriodPicker period={period} dateFrom={dateFrom} dateTo={dateTo}
                onChange={(p) => { setPeriod(p.period); setDateFrom(p.dateFrom); setDateTo(p.dateTo) }} />
              <CountryPicker value={country} onChange={setCountry} />
              {xpView && <SourcePicker value={source} onChange={setSource} />}
              {xpView && <SeverityPicker value={severity} onChange={setSeverity} />}
              <div className="ml-auto flex h-9 items-center gap-3">
                {loading && (
                  <span className="late-placeholder inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />{t("rh.updating")}
                  </span>
                )}
                {changed && (
                  <Button variant="ghost" size="sm" className="h-9 gap-1.5" onClick={reset}>
                    <RotateCcw className="h-3.5 w-3.5" />{t("xp.reset")}
                  </Button>
                )}
              </div>
            </div>
            {xpView && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">{t("xp.types")}</span>
                {EXCEPTION_TYPES.map((tp) => {
                  const on = types.includes(tp)
                  return (
                    <button key={tp} type="button" aria-pressed={on} onClick={() => toggleType(tp)}
                      className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                        on ? "border-border bg-muted text-foreground" : "border-border bg-background text-muted-foreground hover:bg-muted/60")}>
                      <span className={cn("h-2 w-2 rounded-full", !on && "opacity-40")} style={{ background: typeColor(tp) }} />
                      {t(`dash.hist.type.${tp}`)}
                    </button>
                  )
                })}
              </div>
            )}
            {/* a day whose file is missing must not read as a day without incidents: said only when it happens */}
            {canXp && <DataCompleteness problemsOnly className="mt-3" />}
            {(place || xo || error) && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                {place && <PlaceChip place={place} name={sp.get("name")} onClear={() => setParams({ lat: null, lon: null, r: null, name: null })} />}
                {xo && (
                  <p className="text-xs text-muted-foreground">
                    {t("xp.window", { from: xo.window.start ? date(xo.window.start) : t("xp.firstEvent"), to: date(xo.window.end) })}
                  </p>
                )}
                {error && <p className="text-sm text-destructive">{t("hist.m4.loadFailed")} ({error})</p>}
              </div>
            )}
          </section>
        )}

        {filtered && empty && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{xpView ? (xo?.data_last_event_at ? t("xp.emptyPeriod") : t("xp.emptyAll")) : t("hist.m4.empty")}</span>
          </div>
        )}

        <TabsContent value="map">
          <MapTab layer={layer} layers={layers} onLayer={(l) => setParams({ layer: l === layers[0] ? null : l })}
            risk={risk.data} xp={xp.data} loading={loading} pending={pending} center={center} placeHref={placeHref} />
        </TabsContent>
        <TabsContent value="trends">
          <TrendsTab xp={xp.data} risk={risk.data} canXp={canXp} pending={pending} types={types} onOnlyType={onlyType} />
        </TabsContent>
        {canRisk && <TabsContent value="route"><RouteTab /></TabsContent>}
      </Tabs>
    </>
  )
}
