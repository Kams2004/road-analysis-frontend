"use client"

/**
 * What the Risk history & trends screen loads. Two groups, one per right: the risk scores
 * (`historical`) and the exception statistics (`driver_behaviour`). A group is fetched only once the
 * screen shows it, then again with each change of filter; the figures of the previous filter stay on
 * screen while the new ones load.
 */
import { useEffect, useState } from "react"
import { HIGH_RISK } from "@/components/historical-route-map"
import {
  getBreakdowns, getHeatmap, getHistHeatmap, getHistOverview, getHistTrends, getHistZones, getOverview, getTrends,
  getZones, type Breakdowns, type Heatmap, type HistCell, type HistOverview, type HistTrend, type Overview,
  type PatternFilters, type Trends, type ZoneList,
} from "@/lib/exception-patterns-api"

export interface RiskData { overview: HistOverview; cells: HistCell[]; zones: HistCell[]; trend: HistTrend }
export interface XpData { overview: Overview; breakdowns: Breakdowns; heat: Heatmap; trends: Trends; zones: ZoneList }

export interface Loaded<T> { data: T | null; loading: boolean; error: string | null }

function useLoad<T>(load: () => Promise<T>, enabled: boolean, deps: unknown[]): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ data: null, loading: enabled, error: null })
  useEffect(() => {
    if (!enabled) return
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    load()
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((e: Error) => alive && setState((s) => ({ ...s, loading: false, error: e.message })))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps])
  return state
}

export function useRiskData(filters: PatternFilters, enabled: boolean): Loaded<RiskData> {
  return useLoad(async () => {
    const [overview, cells, zones, trend] = await Promise.all([
      getHistOverview(filters), getHistHeatmap(filters), getHistZones(filters, HIGH_RISK, 50), getHistTrends(filters),
    ])
    return { overview, cells, zones, trend }
  }, enabled, [filters])
}

export function useXpData(filters: PatternFilters, enabled: boolean, reload: number): Loaded<XpData> {
  return useLoad(async () => {
    const [overview, breakdowns, heat, trends, zones] = await Promise.all([
      getOverview(filters), getBreakdowns(filters), getHeatmap(filters), getTrends(filters), getZones(filters),
    ])
    return { overview, breakdowns, heat, trends, zones }
  }, enabled, [filters, reload])
}
