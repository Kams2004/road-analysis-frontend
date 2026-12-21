"use client"

/**
 * Trends tab of Risk history & trends: how the exceptions evolve (one line per type), when they
 * happen (weekday × hour grid), what they are (one table row per type) and how they split
 * (severity; provider, country or excess over the limit). A user without the exception statistics
 * right sees the one thing the risk history offers here: the number of events over time.
 */
import { useMemo, useState } from "react"
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Panel, EmptyState } from "@/components/dashboard/panel"
import { AXIS_TICK, SEVERITY_COLOR, TOOLTIP_STYLE, useDates } from "@/components/exception-patterns/shared"
import { EXCEPTION_TYPES, type ExceptionType } from "@/lib/exception-patterns-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { RiskData, XpData } from "./data"
import { RiskKpis, XpKpis } from "./kpis"
import { BarsSkeleton, ChartSkeleton, GridSkeleton, RowsSkeleton } from "./skeletons"
import { MiniShare, RankBars, Segmented, ShareBar, TypeDot, WeekGrid, typeColor, type Part } from "./parts"

const SEV_ORDER = ["high", "medium", "low", "unknown"] as const
type Split = "source" | "country" | "excess"

export function TrendsTab({ xp, risk, canXp, pending, types, onOnlyType }: {
  xp: XpData | null
  risk: RiskData | null
  canXp: boolean
  /** The first figures are on their way. */
  pending: boolean
  /** The types kept by the filter. */
  types: ExceptionType[]
  onOnlyType: (tp: ExceptionType) => void
}) {
  return canXp ? <Exceptions xp={xp} pending={pending} types={types} onOnlyType={onOnlyType} /> : <RiskTrend risk={risk} pending={pending} />
}

function Exceptions({ xp, pending, types, onOnlyType }: {
  xp: XpData | null
  pending: boolean
  types: ExceptionType[]
  onOnlyType: (tp: ExceptionType) => void
}) {
  const { t, locale } = useI18n()
  const { bucket } = useDates()
  const [split, setSplit] = useState<Split>("source")
  const o = xp?.overview ?? null
  const typeLabel = (tp: string) => t(`dash.hist.type.${tp}`)
  const sevParts = (by: Record<string, number>): Part[] =>
    SEV_ORDER.map((k) => ({ key: k, label: t(`xp.sev.${k}`), value: by[k] ?? 0, color: SEVERITY_COLOR[k] }))

  const rows = useMemo(() => (o?.by_type ?? []).filter((s) => s.count > 0).sort((a, b) => b.count - a.count), [o])
  // one line per type that has exceptions, in the fixed order of the types (a colour never moves)
  const lines = useMemo(() => EXCEPTION_TYPES.filter((tp) => rows.some((r) => r.event_type === tp)), [rows])
  const series = useMemo(() => (xp?.trends.series ?? []).map((b) => ({ ...b, label: bucket(b.bucket, xp!.trends.unit) })), [xp, bucket])
  const isolated = types.length === 1 ? types[0] : null

  const sevTotals = useMemo(() => {
    const acc: Record<string, number> = {}
    for (const r of xp?.breakdowns.by_severity ?? []) acc[r.key] = r.count
    return acc
  }, [xp])
  const splitRows = useMemo(() => {
    const b = xp?.breakdowns
    if (!b) return []
    if (split === "source") return b.by_source.map((r) => ({ key: r.key, label: r.key, value: r.count }))
    if (split === "country") return b.by_country.map((r) => ({ key: r.key || "?", label: r.key || t("xp.bd.unknownCountry"), value: r.count }))
    return b.by_excess_band.map((r) => ({ key: r.key, label: `+ ${r.key} %`, value: r.count }))
  }, [xp, split, t])

  const none = !!o && o.total_events === 0

  return (
    <>
      <XpKpis overview={o} pending={pending} />

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Panel title={t("rh.trend.xp", { unit: t(`xp.unit.${xp?.trends.unit ?? "month"}`) })} className="xl:col-span-3">
          {pending ? <ChartSkeleton /> : !xp ? <div className="h-72" /> : none || series.every((b) => !b.total) ? <EmptyState>{t("xp.noData")}</EmptyState> : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
                  <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: "var(--popover-foreground)" }}
                    cursor={{ stroke: "var(--muted-foreground)", strokeOpacity: 0.4 }} />
                  <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "var(--foreground)" }}
                    formatter={(v) => <span className="text-foreground">{v}</span>} />
                  {lines.map((tp) => (
                    <Line key={tp} type="monotone" dataKey={tp} name={typeLabel(tp)} stroke={typeColor(tp)} strokeWidth={2}
                      dot={series.length <= 2 ? { r: 3 } : false} activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
                      isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title={t("rh.when.title")} className="xl:col-span-2">
          {pending ? <GridSkeleton /> : !xp ? <div className="h-72" /> : !xp.trends.by_weekday_hour?.some((r) => r.some(Boolean))
            ? <EmptyState>{t("xp.noData")}</EmptyState>
            : <WeekGrid grid={xp.trends.by_weekday_hour} />}
        </Panel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Panel title={t("rh.types.title")} className="xl:col-span-3" bodyClassName="pb-2">
          {pending ? <RowsSkeleton rows={4} /> : rows.length === 0 ? <EmptyState>{xp ? t("xp.noData") : ""}</EmptyState> : (
            <>
              <div className="-mx-4 overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead>
                    <tr className="border-y border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-2 font-medium">{t("rh.types.type")}</th>
                      <th className="px-2 py-2 text-right font-medium">{t("xp.col.events")}</th>
                      <th className="px-2 py-2 text-right font-medium">{t("rh.types.share")}</th>
                      <th className="w-24 px-2 py-2 font-medium">{t("rh.types.severity")}</th>
                      <th className="px-2 py-2 text-right font-medium">{t("rh.types.speed")}</th>
                      <th className="px-2 py-2 text-right font-medium">{t("rh.types.excess")}</th>
                      <th className="px-4 py-2 text-right font-medium">{t("rh.types.peak")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr key={s.event_type} onClick={() => onOnlyType(s.event_type)} aria-selected={isolated === s.event_type}
                        className={cn("cursor-pointer border-b border-border last:border-0 hover:bg-muted/50", isolated === s.event_type && "bg-muted")}>
                        <td className="px-4 py-2.5">
                          <button type="button" className="inline-flex items-center gap-2 whitespace-nowrap text-left font-medium text-foreground focus-visible:underline focus-visible:outline-none">
                            <TypeDot type={s.event_type} className="h-2.5 w-2.5" />{typeLabel(s.event_type)}
                          </button>
                        </td>
                        <td className="px-2 py-2.5 text-right font-medium tabular-nums">{s.count.toLocaleString(locale)}</td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-muted-foreground">{Math.round(s.share * 100)} %</td>
                        <td className="px-2 py-2.5"><MiniShare parts={sevParts(s.by_severity)} label={t("rh.types.severity")} /></td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{s.avg_speed_kmh != null ? `${s.avg_speed_kmh} km/h` : "—"}</td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{s.avg_excess_pct != null ? `+ ${s.avg_excess_pct} %` : "—"}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{s.peak_hour != null ? `${s.peak_hour} h` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Panel>

        <div className="flex flex-col gap-4 xl:col-span-2">
          <Panel title={t("rh.sev.title")}>
            {pending ? <BarsSkeleton rows={2} /> : Object.values(sevTotals).some(Boolean)
              ? <ShareBar parts={sevParts(sevTotals)} />
              : <EmptyState>{xp ? t("xp.noData") : ""}</EmptyState>}
          </Panel>
          <Panel title={t("rh.split.title")} className="flex-1"
            actions={(
              <Segmented label={t("rh.split.title")} value={split} onChange={setSplit}
                options={(["source", "country", "excess"] as const).map((k) => ({ value: k, label: t(`rh.split.${k}`) }))} />
            )}>
            {pending ? <BarsSkeleton /> : splitRows.every((r) => !r.value) ? <EmptyState>{xp ? t("xp.noData") : ""}</EmptyState> : (
              <>
                <RankBars rows={splitRows} ordered={split === "excess"} className="pt-1" />
                {split === "excess" && <p className="mt-3 text-xs text-muted-foreground">{t("rh.split.excessNote")}</p>}
              </>
            )}
          </Panel>
        </div>
      </div>
    </>
  )
}

/** Without the exception statistics: the events of the risk history over time — one series, one axis. */
function RiskTrend({ risk, pending }: { risk: RiskData | null; pending: boolean }) {
  const { t } = useI18n()
  const { bucket } = useDates()
  const trend = risk?.trend
  const series = useMemo(() => (trend?.series ?? []).map((p) => ({ ...p, label: bucket(p.bucket, trend!.unit) })), [trend, bucket])
  return (
    <>
      <RiskKpis overview={risk?.overview ?? null} pending={pending} />
      <Panel title={t("rh.trend.risk", { unit: t(`xp.unit.${trend?.unit ?? "month"}`) })} className="mt-4">
        {pending ? <ChartSkeleton /> : !risk ? <div className="h-72" /> : series.every((p) => !p.events) ? <EmptyState>{t("hist.m4.trendEmpty")}</EmptyState> : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
                <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: "var(--popover-foreground)" }}
                  cursor={{ stroke: "var(--muted-foreground)", strokeOpacity: 0.4 }} />
                <Area type="monotone" dataKey="events" name={t("dash.hist.col.events")} stroke="#2563eb" strokeWidth={2}
                  fill="#2563eb" fillOpacity={0.12} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
    </>
  )
}
