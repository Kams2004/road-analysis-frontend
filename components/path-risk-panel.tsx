"use client"

/**
 * Risk along a searched route (Live Map): POST /historical/risk/path cuts the route into
 * homogeneous sections with an ARR level 1–4 from the fleet exceptions and the validated hazards
 * in the corridor. The panel shows the route's risk, its sections (click → the section's detail) and
 * black spots; usePathRiskLayer() colours the route on the map: each section by its level, and over it
 * the places where exceptions happened (150 m zones), coloured by the worst severity seen there and
 * as wide as the number of times it happened.
 */
import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, ChevronDown, Info, Loader2, ShieldAlert, X } from "lucide-react"
import type { RouteRiskLayer } from "@/components/detection-map"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  LEVEL_COLORS, NO_DATA_COLOR, SEVERITIES, SEVERITY_COLORS, fetchPathRisk,
  type LatLon, type PathRisk, type PathSection, type PathZone, type Severity,
} from "@/lib/routes-api"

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

/** Line width of an exception zone: wider the more often it happened there (1 → 5 px, 16+ → 17 px). */
export const zoneWeight = (n: number) => Math.min(17, 5 + 3 * Math.log2(Math.max(1, n)))

/** The section a km falls in (sections are contiguous, by km). */
export const sectionAt = (sections: PathSection[], km: number) =>
  sections.find((s) => km >= s.from_km && km <= s.to_km) ?? null

function useLabels() {
  const { t } = useI18n()
  return {
    t,
    type: (k: string) => { const key = `dash.hist.type.${k}`; const v = t(key); return v === key ? k.replace(/_/g, " ").toLowerCase() : v },
    sev: (s: string) => t(`rt.sev.${SEVERITIES.includes(s as Severity) ? s : "unknown"}`),
  }
}

const sortedEntries = (o: Record<string, number> | undefined) => Object.entries(o ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])

/** Map layer: sections coloured by level (clickable), exception zones over them, black spots. */
export function usePathRiskLayer(risk: PathRisk | null, show: boolean, selected: number | null): RouteRiskLayer | null {
  const L = useLabels()
  const { t } = L
  return useMemo(() => {
    if (!risk || !show) return null
    const sevLine = (o: Record<string, number>) =>
      SEVERITIES.filter((s) => o[s]).map((s) => `<span style="color:${SEVERITY_COLORS[s]}">●</span> ${esc(L.sev(s))} ${o[s]}`).join(" · ")
    return {
      selected: selected === null ? null : `sec:${selected}`,
      sections: risk.sections.map((s) => ({
        id: `sec:${s.index}`, geometry: s.geometry,
        color: s.has_data ? LEVEL_COLORS[s.level] : NO_DATA_COLOR, noData: !s.has_data,
        tooltip: `<b>${esc(t("rt.sec.title", { n: s.index, from: s.from_km.toFixed(1), to: s.to_km.toFixed(1) }))}</b><br/>`
          + (s.has_data ? `${esc(t(`rt.risk.level.${s.level}`))} (${pct(s.score)} %) · `
            + t("rt.risk.counts", { events: s.events, hazards: Object.values(s.hazards).reduce((a, b) => a + b, 0), spots: s.black_spots })
            : esc(t("rt.risk.noDataShort")))
          + `<br/><i>${esc(t("rt.sec.clickHint"))}</i>`,
      })),
      zones: (risk.zones ?? []).map((z: PathZone) => ({
        id: `zone:${z.grid_cell_id}`, geometry: z.geometry, color: SEVERITY_COLORS[z.severity] ?? SEVERITY_COLORS.unknown,
        weight: zoneWeight(z.events), count: z.events,
        section: (() => { const s = sectionAt(risk.sections, z.km); return s ? `sec:${s.index}` : null })(),
        tooltip: `<b>${esc(t("rt.zone.tip", { km: z.km.toFixed(1), n: z.events }))}</b><br/>`
          + `${esc(t("rt.zone.worst", { sev: L.sev(z.severity) }))}<br/>`
          + sortedEntries(z.by_type).map(([k, n]) => `${esc(L.type(k))} ${n}`).join(" · ") + "<br/>"
          + sevLine(z.by_severity),
      })),
      spots: risk.hotspots.map((h) => ({
        id: `spot:${h.grid_cell_id}`, lat: h.latitude, lon: h.longitude, color: "#dc2626",
        tooltip: `<b>${esc(t("rt.risk.spot", { km: h.km.toFixed(1) }))}</b>${h.place ? `<br/>${esc(h.place)}` : ""}<br/>${pct(h.score)}% · ${t("dash.hist.col.events")}: ${h.events}`,
      })),
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [risk, show, selected, t])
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

export function PathRiskPanel({ risk, loading, error, show, onShow, onFocus, selected, onSelect }: {
  risk: PathRisk | null
  loading: boolean
  error: string | null
  show: boolean
  onShow: (v: boolean) => void
  onFocus: (id: string) => void
  selected: number | null
  onSelect: (index: number) => void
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
                  <th className="px-2 py-1.5 font-medium">#</th>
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
                    <tr key={s.index} onClick={() => onSelect(s.index)}
                      className={cn("cursor-pointer border-t border-border/60 hover:bg-muted/50", selected === s.index && "bg-primary/10")}>
                      <td className="px-2 py-1.5 font-medium tabular-nums">{s.index}</td>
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

/** The section clicked on the map (or in the table): what makes its level, and where its exceptions are. */
export function RiskSectionCard({ risk, section, clusters, onClose, onFocus, onStep }: {
  risk: PathRisk
  section: PathSection
  /** Detected hazards (clusters) shown on this section. */
  clusters: number
  onClose: () => void
  onFocus: (id: string) => void
  onStep: (index: number) => void
}) {
  const L = useLabels()
  const { t } = L
  const zones = (risk.zones ?? []).filter((z) => z.km >= section.from_km && z.km <= section.to_km)
  const top = [...zones].sort((a, b) => b.events - a.events || b.score - a.score).slice(0, 8)
  const spots = risk.hotspots.filter((h) => h.km >= section.from_km && h.km <= section.to_km)
  const bySev = section.events_by_severity ?? {}
  const sevTotal = Object.values(bySev).reduce((a, b) => a + b, 0)
  const hazards = sortedEntries(section.hazards)
  const last = risk.sections.length

  return (
    <div className="rounded-xl border border-border bg-card p-3 text-xs shadow-sm">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 h-3 w-3 shrink-0 rounded-full ring-2 ring-background" style={{ background: section.has_data ? LEVEL_COLORS[section.level] : NO_DATA_COLOR }} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t("rt.sec.title", { n: section.index, from: section.from_km.toFixed(1), to: section.to_km.toFixed(1) })}</p>
          <p className="text-muted-foreground">{section.length_km.toFixed(1)} km · {t("rt.sec.clusters", { n: clusters })}</p>
        </div>
        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={t("rt.sec.prev")} disabled={section.index <= 1}
          onClick={() => onStep(section.index - 1)}>‹</Button>
        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={t("rt.sec.next")} disabled={section.index >= last}
          onClick={() => onStep(section.index + 1)}>›</Button>
        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={t("rt.sec.clear")} title={t("rt.sec.clear")} onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <LevelBadge level={section.level} score={section.score} noData={!section.has_data} />
        {section.has_data && (
          <span className="text-muted-foreground">
            {t("rt.sec.why", { density: pct(section.density_score), spot: pct(section.hotspot_score) })}
          </span>
        )}
      </div>

      {!section.has_data ? (
        <p className="mt-2 rounded-md bg-muted/50 px-2 py-1.5 text-muted-foreground">{t("rt.sec.none")}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {section.events > 0 && (
            <div>
              <p className="mb-1 font-medium">{t("rt.sec.exceptions", { n: section.events })}</p>
              {sevTotal > 0 && (
                <>
                  <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                    {SEVERITIES.filter((s) => bySev[s]).map((s) => (
                      <span key={s} style={{ width: `${(bySev[s] / sevTotal) * 100}%`, background: SEVERITY_COLORS[s] }} />
                    ))}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                    {SEVERITIES.filter((s) => bySev[s]).map((s) => (
                      <span key={s} className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full" style={{ background: SEVERITY_COLORS[s] }} />{L.sev(s)} <b className="tabular-nums">{bySev[s]}</b>
                      </span>
                    ))}
                  </div>
                </>
              )}
              <div className="mt-1.5 flex flex-wrap gap-1">
                {sortedEntries(section.events_by_type).map(([k, n]) => (
                  <span key={k} className="rounded-full border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">{L.type(k)} · {n}</span>
                ))}
              </div>
            </div>
          )}

          {top.length > 0 && (
            <div>
              <p className="mb-1 font-medium">{t("rt.sec.zones", { n: zones.length })}</p>
              <ul className="divide-y divide-border/60 rounded-md border border-border">
                {top.map((z) => (
                  <li key={z.grid_cell_id}>
                    <button type="button" onClick={() => onFocus(`zone:${z.grid_cell_id}`)}
                      className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-muted/50">
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white tabular-nums"
                        style={{ background: SEVERITY_COLORS[z.severity] ?? SEVERITY_COLORS.unknown }}>{z.events}</span>
                      <span className="tabular-nums">km {z.km.toFixed(1)}</span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {sortedEntries(z.by_type).map(([k, n]) => `${L.type(k)} ${n}`).join(" · ")}
                      </span>
                      <span className="shrink-0 text-[11px]" style={{ color: SEVERITY_COLORS[z.severity] }}>{L.sev(z.severity)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(hazards.length > 0 || spots.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {hazards.map(([k, n]) => (
                <span key={k} className="rounded-full border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">{t(`pmap.type.${k}`)} · {n}</span>
              ))}
              {spots.map((h) => (
                <button key={h.grid_cell_id} type="button" onClick={() => onFocus(`spot:${h.grid_cell_id}`)}
                  className="rounded-full border border-red-500/30 bg-red-500/5 px-2 py-0.5 text-[11px] text-red-700 hover:bg-red-500/10 dark:text-red-400">
                  {t("rt.risk.spot", { km: h.km.toFixed(1) })} · {pct(h.score)}%
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Map legend lines for the risk layer: section levels, exception severities, width = how many. */
export function RiskLegend() {
  const L = useLabels()
  const { t } = L
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("rt.legend.levels")}</p>
      <div className="flex flex-wrap gap-x-2 gap-y-1">
        {[1, 2, 3, 4].map((l) => (
          <span key={l} className="inline-flex items-center gap-1"><span className="h-1.5 w-4 rounded-full" style={{ background: LEVEL_COLORS[l] }} />{t(`rt.risk.level.${l}`)}</span>
        ))}
        <span className="inline-flex items-center gap-1"><span className="h-1 w-4 rounded-full" style={{ background: NO_DATA_COLOR }} />{t("rt.risk.noDataShort")}</span>
      </div>
      <p className="pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("rt.legend.severity")}</p>
      <div className="flex flex-wrap gap-x-2 gap-y-1">
        {SEVERITIES.map((s) => (
          <span key={s} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SEVERITY_COLORS[s] }} />{L.sev(s)}</span>
        ))}
      </div>
      <p className="flex items-center gap-1.5 text-muted-foreground">
        <span className="inline-flex items-end gap-0.5">
          {[1, 4, 16].map((n) => <span key={n} className="w-1.5 rounded-sm bg-muted-foreground/70" style={{ height: zoneWeight(n) }} />)}
        </span>
        {t("rt.legend.width")}
      </p>
    </div>
  )
}
