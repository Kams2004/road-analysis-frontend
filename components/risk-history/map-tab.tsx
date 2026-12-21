"use client"

/**
 * Map tab of Risk history & trends: one map with two layers — the risk score of each grid cell, or
 * where the exceptions concentrate — and, next to it, the places of the layer shown, worst first.
 * A user sees only the layers their rights open; with one layer there is no switch.
 */
import { useMemo, useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { ChevronRight, Loader2 } from "lucide-react"
import { MapSkeleton } from "@/components/map-skeleton"
import { InfoTip } from "@/components/info-tip"
import { Panel, EmptyState } from "@/components/dashboard/panel"
import { riskColor } from "@/components/historical-route-map"
import type { LatLon, MapCell, MapCircle } from "@/components/analytics-cell-map"
import { intensityColor } from "@/components/exception-patterns/shared"
import { EXCEPTION_TYPES, TYPE_COLORS } from "@/lib/exception-patterns-api"
import { useI18n } from "@/lib/i18n"
import type { RiskData, XpData } from "./data"
import { RiskKpis, XpKpis } from "./kpis"
import { RowsSkeleton } from "./skeletons"
import { ScorePill, Segmented, Swatches, TypeDot } from "./parts"

const CellMap = dynamic(() => import("@/components/analytics-cell-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  ),
})

export type Layer = "risk" | "xp"
export interface PlaceTarget { lat: number; lon: number; r: number; name: string }

export function MapTab({ layer, layers, onLayer, risk, xp, loading, pending, center, placeHref }: {
  layer: Layer
  /** The layers this user may see (one or two). */
  layers: Layer[]
  onLayer: (l: Layer) => void
  risk: RiskData | null
  xp: XpData | null
  loading: boolean
  /** The first figures of this layer are on their way. */
  pending: boolean
  center: LatLon | null
  /** Address of the other view of a place: its exception trends, or its risk score. */
  placeHref: (to: "trends" | "risk", p: PlaceTarget) => string
}) {
  const { t, locale } = useI18n()
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null)
  const select = (id: string) => setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }))
  const typeLabel = (tp: string) => t(`dash.hist.type.${tp}`)
  const size = risk?.overview.cell_size_m ?? 150
  const points = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: n < 10 ? 1 : 0 })

  const cells = useMemo<MapCell[]>(() => {
    if (layer === "risk") {
      return (risk?.cells ?? []).map((c) => {
        const low = c.coverage === "low"
        return {
          id: c.grid_cell_id, lat: c.center_latitude, lon: c.center_longitude, sizeM: size,
          color: low ? "#64748b" : riskColor(c.historical_risk_score),
          fillOpacity: low ? 0.15 : 0.5, dashed: low, weight: low ? 1.5 : 1,
          tooltip: `<b>${c.place ?? c.road_name ?? c.grid_cell_id}</b><br/>${t("dash.hist.col.score")}: ${Math.round(c.historical_risk_score * 100)} %${c.risk_points != null ? ` (${t("rh.list.points", { n: points(c.risk_points) })})` : ""} · ${t("dash.hist.col.events")}: ${c.total_events}<br/>${t("hist.m4.coverage")}: ${t(`hist.m4.cov.${c.coverage}`)}`,
        }
      })
    }
    const heat = xp?.heat
    if (!heat) return []
    const max = heat.max_count || 1
    return heat.cells.map((c) => {
      const parts = EXCEPTION_TYPES.filter((tp) => c.by_type[tp]).map((tp) => `${t(`dash.hist.type.${tp}`)}: ${c.by_type[tp]}`)
      const high = c.high_severity ? `<br/>${t("xp.map.high", { n: c.high_severity })}` : ""
      return {
        id: c.cell_id, lat: c.latitude, lon: c.longitude, sizeM: heat.cell_size_m,
        color: intensityColor(c.count / max), fillOpacity: 0.25 + 0.45 * (c.count / max),
        tooltip: `<b>${t("xp.map.events", { n: c.count })}</b>${high}<br/>${parts.join("<br/>")}`,
      }
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer, risk, xp, size, t, locale])

  const circles = useMemo<MapCircle[]>(() => (layer !== "xp" || !xp) ? [] : xp.zones.items.map((z) => ({
    id: `zone:${z.cell_id}`, lat: z.latitude, lon: z.longitude, radiusM: z.radius_m * 1.3,
    color: TYPE_COLORS[z.dominant_type] ?? "#dc2626",
    tooltip: `<b>${t("xp.zones.zone", { n: z.rank })}</b> · ${z.place ?? z.road_name ?? ""}<br/>${t("xp.zones.dominant")}: ${t(`dash.hist.type.${z.dominant_type}`)}<br/>${t("xp.map.events", { n: z.events })}`,
  })), [layer, xp, t])

  const ready = layer === "risk" ? !!risk : !!xp
  const listCount = layer === "risk" ? risk?.zones.length : xp?.zones.total
  const canLink = layers.length > 1

  return (
    <>
      {layer === "risk" ? <RiskKpis overview={risk?.overview ?? null} pending={pending} /> : <XpKpis overview={xp?.overview ?? null} pending={pending} />}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Panel title={t(`rh.map.${layer}`)} className="xl:col-span-3" bodyClassName="p-0"
          actions={layers.length > 1 && (
            <Segmented label={t("rh.layer")} value={layer} onChange={onLayer}
              options={layers.map((l) => ({ value: l, label: t(`rh.layer.${l}`) }))} />
          )}>
          <div className="relative h-[30rem] w-full overflow-hidden">
            <CellMap cells={cells} circles={circles} center={center} focus={focus} onSelect={select} />
            {pending && <MapSkeleton square label={t("rh.updating")} />}
            {ready && cells.length === 0 && !loading && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[500] flex justify-center px-4">
                <span className="rounded-full bg-background/90 px-3 py-1 text-xs text-muted-foreground shadow">
                  {t(layer === "risk" ? "hist.m4.heatmapEmpty" : "xp.heatmap.empty")}
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            {layer === "risk" ? (
              <>
                <Swatches label={t("rh.legend.score")}
                  items={[["#10b981", "< 25 %"], ["#f59e0b", "25–50 %"], ["#f97316", "50–75 %"], ["#dc2626", "≥ 75 %"]]} />
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-sm border border-dashed border-slate-500 bg-slate-500/20" />
                  {t("hist.m4.lowCoverageLegend")}
                </span>
                <InfoTip>{t("rh.legend.scoreNote", { days: risk?.overview.half_life_days ?? 90, sat: risk?.overview.saturation_weight ?? 20 })}</InfoTip>
              </>
            ) : (
              <Swatches label={t("rh.legend.density")}
                items={[["#fde047", "< 25 %"], ["#f59e0b", "25–50 %"], ["#ea580c", "50–75 %"], ["#b91c1c", "≥ 75 %"]]} />
            )}
          </div>
        </Panel>

        <Panel title={t(`rh.list.${layer}`)} className="xl:col-span-2" bodyClassName="pb-1"
          actions={listCount ? <span className="text-xs text-muted-foreground">{t("rh.list.count", { n: listCount.toLocaleString(locale) })}</span> : null}>
          {pending ? <RowsSkeleton rows={8} className="border-t border-border" /> : layer === "risk" ? (
            !risk?.zones.length ? <EmptyState>{ready ? t("hist.m4.zonesEmpty") : ""}</EmptyState> : (
              <ul className="-mx-4 max-h-[31rem] divide-y divide-border overflow-auto border-t border-border">
                {risk.zones.map((z) => {
                  const name = z.place || z.road_name || `${z.center_latitude.toFixed(4)}, ${z.center_longitude.toFixed(4)}`
                  return (
                    <li key={z.grid_cell_id}>
                      <div role="button" tabIndex={0} onClick={() => select(z.grid_cell_id)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(z.grid_cell_id) } }}
                        className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-foreground" title={z.place && z.road_name ? z.road_name : undefined}>{name}</p>
                          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                            <span>{t("xp.map.events", { n: z.total_events.toLocaleString(locale) })}</span>
                            <span>{t("hist.m4.coverage")} : {t(`hist.m4.cov.${z.coverage}`)}</span>
                            {canLink && (
                              <Link onClick={(e) => e.stopPropagation()} className="inline-flex items-center font-medium text-primary hover:underline"
                                href={placeHref("trends", { lat: z.center_latitude, lon: z.center_longitude, r: Math.round(size / 2), name: z.place || z.road_name || "" })}>
                                {t("rh.list.trendsHere")}<ChevronRight className="h-3 w-3" />
                              </Link>
                            )}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5">
                          <ScorePill score={z.historical_risk_score} />
                          {z.risk_points != null && (
                            <span className="text-xs tabular-nums text-muted-foreground">{t("rh.list.points", { n: points(z.risk_points) })}</span>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )
          ) : (
            !xp?.zones.items.length ? <EmptyState>{ready ? t("xp.zones.empty") : ""}</EmptyState> : (
              <ul className="-mx-4 max-h-[31rem] divide-y divide-border overflow-auto border-t border-border">
                {xp.zones.items.map((z) => {
                  const name = z.place || z.road_name || `${z.latitude.toFixed(4)}, ${z.longitude.toFixed(4)}`
                  return (
                    <li key={z.cell_id}>
                      <div role="button" tabIndex={0} onClick={() => select(`zone:${z.cell_id}`)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(`zone:${z.cell_id}`) } }}
                        className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                        <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{z.rank}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-foreground" title={z.place && z.road_name ? z.road_name : undefined}>{name}</p>
                          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5">
                              <TypeDot type={z.dominant_type} />{typeLabel(z.dominant_type)} {Math.round(z.dominant_share * 100)} %
                            </span>
                            {z.high_severity > 0 && <span>{t("xp.map.high", { n: z.high_severity.toLocaleString(locale) })}</span>}
                            {canLink && (
                              <Link onClick={(e) => e.stopPropagation()} className="inline-flex items-center font-medium text-primary hover:underline"
                                href={placeHref("risk", { lat: z.latitude, lon: z.longitude, r: Math.round(z.radius_m), name: z.place || z.road_name || "" })}>
                                {t("rh.list.riskHere")}<ChevronRight className="h-3 w-3" />
                              </Link>
                            )}
                          </p>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-foreground">{z.events.toLocaleString(locale)}</span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )
          )}
        </Panel>
      </div>
    </>
  )
}
