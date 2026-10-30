"use client"

/**
 * Risk along a searched route (Live Map): POST /historical/risk/path cuts the route into
 * homogeneous sections with an ARR level 1–4 from the fleet exceptions and the validated hazards
 * in the corridor. The panel shows the route's risk, its sections (click → zoom) and black spots;
 * pathRiskLayer() colours the route on the map.
 */
import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, ChevronDown, Info, Loader2, ShieldAlert } from "lucide-react"
import type { RouteRiskLayer } from "@/components/detection-map"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { LEVEL_COLORS, NO_DATA_COLOR, fetchPathRisk, type LatLon, type PathRisk } from "@/lib/routes-api"

export function usePathRisk(route: LatLon[] | null, corridorM?: number) {
  const [risk, setRisk] = useState<PathRisk | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    setRisk(null)
    setError(null)
    if (!route || route.length < 2) return
    const ac = new AbortController()
    setLoading(true)
    fetchPathRisk(route, corridorM, ac.signal)
      .then(setRisk)
      .catch((e: Error) => { if (e.name !== "AbortError") setError(e.message) })
      .finally(() => { if (!ac.signal.aborted) setLoading(false) })
    return () => ac.abort()
  }, [route, corridorM])
  return { risk, loading, error }
}

const pct = (x: number) => Math.round(x * 100)
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Map layer: sections coloured by level (no-data dashed grey), black spots as red dots. */
export function usePathRiskLayer(risk: PathRisk | null, show: boolean): RouteRiskLayer | null {
  const { t } = useI18n()
  return useMemo(() => {
    if (!risk || !show) return null
    return {
      sections: risk.sections.map((s) => ({
        id: `sec:${s.index}`, geometry: s.geometry,
        color: s.has_data ? LEVEL_COLORS[s.level] : NO_DATA_COLOR, dashed: !s.has_data,
        tooltip: `<b>${t("rt.risk.km", { from: s.from_km.toFixed(1), to: s.to_km.toFixed(1) })}</b> · `
          + (s.has_data ? `${esc(t(`rt.risk.level.${s.level}`))} (${pct(s.score)}%)<br/>`
            + t("rt.risk.counts", { events: s.events, hazards: Object.values(s.hazards).reduce((a, b) => a + b, 0), spots: s.black_spots })
            : esc(t("rt.risk.noDataShort"))),
      })),
      spots: risk.hotspots.map((h) => ({
        id: `spot:${h.grid_cell_id}`, lat: h.latitude, lon: h.longitude, color: "#dc2626",
        tooltip: `<b>${esc(t("rt.risk.spot", { km: h.km.toFixed(1) }))}</b>${h.place ? `<br/>${esc(h.place)}` : ""}<br/>${pct(h.score)}% · ${t("dash.hist.col.events")}: ${h.events}`,
      })),
    }
  }, [risk, show, t])
}

export function LevelBadge({ level, score, noData }: { level: number; score?: number; noData?: boolean }) {
  const { t } = useI18n()
  const color = noData ? NO_DATA_COLOR : LEVEL_COLORS[level]
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums"
      style={{ background: color }}>
      {noData ? t("rt.risk.noDataShort") : <>{score !== undefined && `${pct(score)}% · `}{t(`rt.risk.level.${level}`)}</>}
    </span>
  )
}

export function PathRiskPanel({ risk, loading, error, show, onShow, onFocus }: {
  risk: PathRisk | null
  loading: boolean
  error: string | null
  show: boolean
  onShow: (v: boolean) => void
  onFocus: (id: string) => void
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const typeLabel = (k: string) => t(`dash.hist.type.${k}`)

  if (loading) return (
    <p className="inline-flex w-full items-center gap-2 text-xs text-muted-foreground">
      <Loader2 className="h-3.5 w-3.5 animate-spin" />{t("rt.risk.loading")}
    </p>
  )
  if (error) return (
    <p className="inline-flex w-full items-center gap-2 text-xs text-destructive">
      <AlertTriangle className="h-3.5 w-3.5" />{t("rt.risk.failed")} ({error})
    </p>
  )
  if (!risk) return null
  const hazardTotal = risk.hazards

  return (
    <div className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <ShieldAlert className="h-4 w-4 text-muted-foreground" />{t("rt.risk.title")}
        </span>
        <LevelBadge level={risk.level} score={risk.score} />
        <span className="text-muted-foreground" title={t("rt.risk.arrHint")}>
          {t("rt.risk.arr", { n: risk.arr_level, pct: pct(risk.arr_score) })}
        </span>
        <span className="text-muted-foreground">
          {t("rt.risk.counts", { events: risk.events, hazards: hazardTotal, spots: risk.black_spots })}
        </span>
        {risk.km_without_data > 0 && (
          <span className="text-amber-700 dark:text-amber-400">
            {t("rt.risk.noData", { km: risk.km_without_data.toFixed(1), pct: pct(risk.km_without_data / Math.max(risk.length_km, 0.001)) })}
          </span>
        )}
        <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground">
          <input type="checkbox" checked={show} onChange={(e) => onShow(e.target.checked)} />{t("rt.risk.show")}
        </label>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
          {t("rt.risk.sections", { n: risk.sections.length })}
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !open && "-rotate-90")} />
        </button>
      </div>

      {open && (
        <div className="mt-2 space-y-2">
          <div className="max-h-56 overflow-auto rounded-md border border-border bg-background">
            <table className="w-full">
              <thead className="sticky top-0 bg-muted/80 text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur">
                <tr className="text-left">
                  <th className="px-2 py-1.5 font-medium">{t("rt.risk.col.km")}</th>
                  <th className="px-2 py-1.5 font-medium">{t("rt.risk.col.level")}</th>
                  <th className="px-2 py-1.5 text-right font-medium">{t("rt.risk.col.events")}</th>
                  <th className="px-2 py-1.5 text-right font-medium">{t("rt.risk.col.hazards")}</th>
                  <th className="px-2 py-1.5 text-right font-medium">{t("rt.risk.col.spots")}</th>
                  <th className="hidden px-2 py-1.5 font-medium sm:table-cell">{t("rt.risk.col.main")}</th>
                </tr>
              </thead>
              <tbody>
                {risk.sections.map((s) => {
                  const main = Object.entries(s.events_by_type).sort((a, b) => b[1] - a[1])[0]
                  const hz = Object.values(s.hazards).reduce((a, b) => a + b, 0)
                  return (
                    <tr key={s.index} onClick={() => onFocus(`sec:${s.index}`)}
                      className="cursor-pointer border-t border-border/60 hover:bg-muted/50">
                      <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                        {s.from_km.toFixed(1)} → {s.to_km.toFixed(1)}
                        <span className="ml-1 text-[10px] text-muted-foreground">({s.length_km.toFixed(1)} km)</span>
                      </td>
                      <td className="px-2 py-1.5"><LevelBadge level={s.level} score={s.score} noData={!s.has_data} /></td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{s.events}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{hz}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{s.black_spots || ""}</td>
                      <td className="hidden px-2 py-1.5 text-muted-foreground sm:table-cell">{main ? `${typeLabel(main[0])} · ${main[1]}` : "—"}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {risk.hotspots.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground">{t("rt.risk.spots")}:</span>
              {risk.hotspots.map((h) => (
                <button key={h.grid_cell_id} type="button" onClick={() => onFocus(`spot:${h.grid_cell_id}`)}
                  className="rounded-full border border-red-500/30 bg-red-500/5 px-2 py-0.5 text-red-700 hover:bg-red-500/10 dark:text-red-400">
                  km {h.km.toFixed(1)}{h.place ? ` · ${h.place}` : ""} · {pct(h.score)}%
                </button>
              ))}
            </div>
          )}
          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" />{t("rt.risk.method")}
          </p>
        </div>
      )}
    </div>
  )
}
