"use client"

/**
 * The four headline figures of each group of the Risk history & trends screen: a short label, the
 * figure, and what qualifies it written small beside it — so no label is cut.
 */
import { Activity, AlertTriangle, Database, Gauge, Grid3x3, MapPin, ShieldAlert } from "lucide-react"
import { StatCard } from "@/components/stat-card"
import { Skeleton } from "@/components/ui/skeleton"
import type { HistOverview, Overview } from "@/lib/exception-patterns-api"
import { useI18n } from "@/lib/i18n"

const GRID = "grid grid-cols-2 gap-3 lg:grid-cols-4"

function Figure({ value, note }: { value: string; note?: string | null }) {
  return (
    <>
      {value}
      {note && <span className="block text-xs font-medium leading-snug text-muted-foreground sm:ml-2 sm:inline">{note}</span>}
    </>
  )
}

const WAIT = <Skeleton className="my-1 h-5 w-24" />

export function RiskKpis({ overview: o, pending }: { overview: HistOverview | null; pending?: boolean }) {
  const { t, locale } = useI18n()
  const n = (v: number | undefined) => v?.toLocaleString(locale) ?? "—"
  return (
    <div className={GRID}>
      <StatCard icon={ShieldAlert} tone="red" label={t("rh.kpi.highZones")}
        value={pending ? WAIT : <Figure value={n(o?.high_risk_cells)} note={o && t("rh.kpi.maxScore", { max: Math.round(o.max_score * 100) })} />} />
      <StatCard icon={Activity} tone="blue" label={t("rh.kpi.events")}
        value={pending ? WAIT : <Figure value={n(o?.total_events)} note={o && t("rh.kpi.accidents", { n: o.accidents.toLocaleString(locale) })} />} />
      <StatCard icon={Grid3x3} tone="teal" label={t("rh.kpi.cells")}
        value={pending ? WAIT : <Figure value={n(o?.cells)} note={o && t("rh.kpi.grid", { size: o.cell_size_m })} />} />
      <StatCard icon={Database} tone="slate" label={t("rh.kpi.lowCoverage")}
        value={pending ? WAIT : <Figure value={n(o?.low_coverage_cells)} note={o && t("rh.kpi.lowCoverageNote")} />} />
    </div>
  )
}

export function XpKpis({ overview: o, pending }: { overview: Overview | null; pending?: boolean }) {
  const { t, locale } = useI18n()
  const n = (v: number | undefined) => v?.toLocaleString(locale) ?? "—"
  return (
    <div className={GRID}>
      <StatCard icon={Activity} tone="blue" value={pending ? WAIT : n(o?.total_events)} label={t("xp.kpi.events")} trend={o?.change_pct ?? null} />
      <StatCard icon={AlertTriangle} tone="red" label={t("xp.kpi.highShort")}
        value={pending ? WAIT : <Figure value={n(o?.high_severity_events)} note={o && `${Math.round(o.high_severity_share * 100)} %`} />} />
      <StatCard icon={Gauge} tone="orange" label={t("rh.kpi.speed")}
        value={pending ? WAIT : <Figure value={o?.avg_speed_kmh != null ? `${o.avg_speed_kmh} km/h` : "—"}
          note={o?.max_speed_kmh != null ? t("rh.kpi.maxSpeed", { max: o.max_speed_kmh }) : null} />} />
      <StatCard icon={MapPin} tone="teal" label={t("rh.kpi.places")}
        value={pending ? WAIT : <Figure value={n(o?.places)} note={o && t("rh.kpi.placesNote", { sources: o.sources, countries: o.countries })} />} />
    </div>
  )
}
