/**
 * Road risk assessment (ARR — TOTAL "Cahier des charges ARR" 2022): routes, their analysis per
 * direction (sections, criteria, black spots, levels), road-book downloads, §4 preliminary analysis,
 * catalogue of criteria with what the platform measures. Backend: /road-risk (permission module
 * `road_risk`).
 */
import { request } from "@/lib/auth-api"
import { riskColor } from "@/lib/risk"

const P = "/api/proxy/road-risk"

export type Direction = "forward" | "reverse"
export type CriterionStatus = "auto" | "partial" | "v2" | "todo" | "survey"
export type LatLon = [number, number]

export interface Stop { label: string; lat: number; lon: number }

export interface RouteSummary {
  length_km: number | null; level: number | null; pct: number | null
  black_spots: number | null; sections: number | null; computed_at: string | null
}
export interface ArrRoute {
  id: string; name: string; region: string | null; stops: Stop[]; notes: string | null; seeded: boolean
  updated_at: string | null; analyses: Partial<Record<Direction, RouteSummary>>
}

export interface CriterionOption { code: string; label: string; score: number }
export interface Criterion {
  key: string; category: string; label: string; max: number; status: CriterionStatus; source: string
  presence: boolean; in_annex3: boolean; options: CriterionOption[]
}
export interface PreliminaryData { key: string; label: string; options: { score: number; label: string }[] }
export interface Catalogue {
  categories: { key: string; label: string }[]
  criteria: Criterion[]
  levels: Record<string, string>
  preliminary: PreliminaryData[]
  preliminary_levels: Record<string, string>
  osm: OsmStatus
  hazards: { potholes: number; traffic_signs: number; parked_vehicles: number; speed_bumps: number }
}
export interface OsmStatus {
  available: boolean; pbf: boolean; running: boolean; error: string | null
  started_at: string | null; finished_at: string | null
  meta: Record<string, string> | null
}

export interface CriterionValue {
  value: string | null; auto: string | null; evidence: string | null; check: boolean
  overridden: boolean; note: string | null
}
export interface Section {
  index: number; key: string; from_km: number; to_km: number; length_km: number
  start: LatLon; end: LatLon; values: Record<string, CriterionValue>
  total: number; max: number; pct: number; level: number | null; filled: number
  grid_filled: number; grid_total: number; provisional: boolean
  black_spots: string[]; places: string[]; road: string | null; filled_share?: number; filmed: number
  photo?: { image_url: string; km: number; at: string | null } | null
  geometry: LatLon[]
  /** Each geometry point's km (results computed before it: a point every 100 m). */
  geometry_km?: number[]
}
export interface BlackSpot {
  id: string; km: number; along_m: number; latitude: number; longitude: number; kinds: string[]
  label: string; categories: string[]; evidence: string[]; note: string | null; hidden: boolean
  manual?: boolean; photo?: { detection_id?: string; image_url: string; distance_m: number; source?: string; role?: string }
  source?: "map" | "video" | "video+map" | "detections" | "fleet" | "report"
  sources?: string[]; place_id?: string; status?: string; passes?: number
  frames?: { role: string; url: string; s: number }[]
  interval?: { from_km: number; to_km: number; start: LatLon; end: LatLon }
}
export interface AnalysisResult {
  length_km: number
  sections: Section[]
  black_spots: BlackSpot[]
  route_score: { weighted: number; max: number; pct: number; level: number | null; scored_km: number; provisional: boolean }
  bridges: { km: number; length_m: number; name: string | null; lanes: number | null; width: number | null; latitude: number; longitude: number }[]
  counts: Record<string, number>
  data: { osm: Record<string, string> | null; filmed_km: number; fleet_km: number; manual_sections: boolean }
  observation: string
  stops: Stop[]
  /** Everything placed on the route by its km (hazards, accidents, fleet black spots, video places). */
  events?: RouteEvent[]
  /** Localities along the route (OpenStreetMap), by km: names for the analyst's segment ends. */
  places?: RoutePlace[]
}
export interface RoutePlace { name: string; km: number; kind: string | null; offset_m: number; latitude: number; longitude: number }
export interface RouteEvent {
  kind: string; sub: string | null; km: number; lat: number; lon: number; ref: string | null
  info: Record<string, any> | null
}

/** An end of the analyst's segment: a point of the route (km along it, in the direction analysed). */
export interface SegmentEnd { label: string | null; place?: string | null; lat: number; lon: number; km: number }
/** A segment end in words: the place, its letter on the map in brackets (« Édéa (A′) »). */
export function endName(e: { label?: string | null; place?: string | null; km?: number }): string {
  if (e.place && e.label) return `${e.place} (${e.label})`
  return e.place || e.label || (e.km != null ? `PK ${e.km.toFixed(1)}` : "·")
}
export interface SegmentSection {
  index: number; key: string; from_km: number; to_km: number; overlap_km: number; level: number | null
  pct: number | null; provisional: boolean; road: string | null; places: string[]
}
/** The analyst's own segment (A′ → B′): what lies inside it and its risk index (annex 4 formula). */
export interface Segment {
  id: string; name: string; note: string | null; from: SegmentEnd; to: SegmentEnd; off_route?: boolean
  length_km?: number; sections?: SegmentSection[]
  /** Its risk level: its own annex 3 grid ("grid"); before its first computation, its sections ("sections"). */
  score?: { pct: number; level: number | null; provisional: boolean; method?: "grid" | "sections"
    total?: number; max?: number; grid_filled?: number; grid_total?: number; survey_section?: number | null
    weighted?: number; scored_km?: number }
  /** The annex 4 formula on the km of the sections it covers. */
  by_sections?: { weighted: number; max: number; pct: number; level: number | null; scored_km: number; provisional: boolean }
  /** Its own annex 3 grid: criterion → value (as a section's). */
  grid?: Record<string, CriterionValue> | null
  counts?: Record<string, number>
  fleet?: { events: number; max_score: number; by_type: Record<string, number> }
  black_spots?: string[]
  geometry?: LatLon[]
}
export type SegmentEndIn = { label?: string | null; place?: string | null; lat: number; lon: number }
export type SegmentIn = { id?: string; name?: string | null; note?: string | null; from: SegmentEndIn; to: SegmentEndIn }
export type LiveSegment = Segment & { route_id: string; route_name: string; direction: Direction }
export interface RoutePreviewOut { line: LatLon[]; length_km: number; duration_min: number; legs: { km: number; min: number }[] }
export interface RouteGeometry { id: string; name: string; region: string | null; level: number | null; computed: boolean; line: LatLon[] }
export interface Analysis {
  route: ArrRoute; direction: Direction; result: AnalysisResult | null; cuts_km: number[] | null
  observation: string | null; manual_spots: ManualSpot[]; computed_at: string | null
  updated_by: string | null; updated_at: string | null
  segments: Segment[]
}
export interface ManualSpot { id?: string; km: number; label: string; categories: string[]; latitude?: number | null; longitude?: number | null }

export interface Preliminary {
  entity: string | null; values: Record<string, number>; notes: string | null
  score: { total: number; max: number; pct: number; rated: number; of: number; level: "A" | "B" | "C" | null }
  updated_by: string | null; updated_at: string | null
}

export interface RoadRun {
  status: "not_run" | "pending" | "queued" | "running" | "done" | "failed" | "off"
  enabled: boolean; mode?: "video" | "positions" | null; matched?: "osrm" | "gps" | "mixed" | "none" | null
  counts?: Record<string, number>; error?: string | null; runs?: number; requested_by?: string | null
  started_at?: string | null; finished_at?: string | null; video_available?: boolean
}
export type PlaceKind = "bend" | "series" | "bridge_after_bend"
export interface Frame { role: string; url: string; s: number; pos?: LatLon }   // pos: where it was taken
export interface ObservedPlace {
  id: string; kind: PlaceKind; status: "candidate" | "confirmed" | "rejected"; heading: number; lat: number; lon: number
  start: LatLon; end: LatLon; passes: number; jobs: number; stats: Record<string, any>; frames: Frame[]
  note: string | null; reviewed_by: string | null; reviewed_at: string | null; first_seen: string | null; last_seen: string | null
}
export interface Pass {
  id: string; job_id: string; video: string; at: string | null; start_s: number | null; apex_s: number | null
  end_s: number | null; measures: Record<string, any>; frames: Frame[]; matched: string | null; start: LatLon; end: LatLon
}
export interface RoadAnalysisSettings {
  enabled_by_default: boolean; bends: boolean; series: boolean; bridge_after_bend: boolean; views: boolean
  view_every_km: number; frames: boolean
}

const json = (body: unknown) => ({ body: JSON.stringify(body) })
const dir = (d: Direction) => `direction=${d}`

export const arrApi = {
  catalogue: (lang: string) => request<Catalogue>(`${P}/catalogue?lang=${lang === "fr" ? "fr" : "en"}`),
  routes: () => request<{ routes: ArrRoute[] }>(`${P}/routes`).then((r) => r.routes),
  addRoute: (body: { name: string; region?: string | null; stops: Stop[]; notes?: string | null }) =>
    request<ArrRoute>(`${P}/routes`, { method: "POST", ...json(body) }),
  patchRoute: (id: string, body: Partial<{ name: string; region: string | null; stops: Stop[]; notes: string | null }>) =>
    request<ArrRoute>(`${P}/routes/${id}`, { method: "PATCH", ...json(body) }),
  deleteRoute: (id: string) => request<void>(`${P}/routes/${id}`, { method: "DELETE" }),
  analysis: (id: string, d: Direction) => request<Analysis>(`${P}/routes/${id}/analysis?${dir(d)}`),
  compute: (id: string, d: Direction) => request<Analysis>(`${P}/routes/${id}/analysis/compute?${dir(d)}`, { method: "POST" }),
  patch: (id: string, d: Direction, body: {
    values?: Record<string, Record<string, { value?: string | null; note?: string | null } | null>>
    spot_notes?: Record<string, { note?: string | null; hidden?: boolean } | null>
    cuts_km?: number[] | null
    manual_spots?: ManualSpot[]
    observation?: string | null
    segments?: SegmentIn[]
  }) => request<Analysis>(`${P}/routes/${id}/analysis?${dir(d)}`, { method: "PATCH", ...json(body) }),
  routesGeometry: () => request<{ routes: RouteGeometry[] }>(`${P}/routes/geometry`).then((r) => r.routes),
  /** Every route's road + the national triangle (Douala – Yaoundé – Bafoussam), the live map's main axes. */
  network: () => request<{ routes: RouteGeometry[]; triangle: LatLon[] }>(`${P}/routes/geometry`),
  /** The road through the stops of a route being drawn (nothing saved). */
  routePreview: (stops: { lat: number; lon: number }[]) =>
    request<RoutePreviewOut>(`${P}/routes/preview`, { method: "POST", ...json({ stops }) }),
  allSegments: () => request<{ segments: LiveSegment[] }>(`${P}/segments`).then((r) => r.segments),
  preliminary: () => request<Preliminary>(`${P}/preliminary`),
  savePreliminary: (body: { entity: string | null; values: Record<string, number | null>; notes: string | null }) =>
    request<Preliminary>(`${P}/preliminary`, { method: "PUT", ...json(body) }),
  osm: () => request<OsmStatus>(`${P}/osm`),
  jobRoad: (jobId: string) => request<RoadRun>(`${P}/jobs/${jobId}/road-analysis`),
  jobRoadRun: (jobId: string) => request<RoadRun>(`${P}/jobs/${jobId}/road-analysis`, { method: "POST" }),
  /** download = false: re-measure from the stored positions, keeping the earlier pictures (fast). */
  runAll: (onlyMissing = true, download = true) =>
    request<{ queued: number; videos: number }>(`${P}/road-analysis/run-all?only_missing=${onlyMissing}&download=${download}`, { method: "POST" }),
  observed: (q: { kind?: string; status?: string; sharp?: boolean; limit?: number; offset?: number }) => {
    const u = new URLSearchParams()
    Object.entries(q).forEach(([k, v]) => v !== undefined && v !== "" && u.set(k, String(v)))
    return request<{ total: number; items: ObservedPlace[]; by_status: Record<string, number>; by_kind: Record<string, number> }>(`${P}/observed?${u}`)
  },
  patchObserved: (id: string, body: { status?: ObservedPlace["status"]; note?: string | null }) =>
    request<ObservedPlace>(`${P}/observed/${id}`, { method: "PATCH", ...json(body) }),
  passes: (id: string) => request<{ items: Pass[] }>(`${P}/observed/${id}/passes`).then((r) => r.items),
  roadSettings: () => request<Record<string, unknown>>(`/api/proxy/platform-settings/`)
    .then((all) => all.road_analysis as RoadAnalysisSettings),
  saveRoadSettings: (body: Partial<RoadAnalysisSettings>) =>
    request<RoadAnalysisSettings>(`/api/proxy/platform-settings/road_analysis`, { method: "PUT", ...json(body) }),
  osmRefresh: () => request<OsmStatus>(`${P}/osm/refresh`, { method: "POST" }),
}

/** Download the road-book (PDF or Excel) through the console proxy. */
/** The road-book file, saved by the browser. `onProgress` gets the share received (0–1) once the server
 * starts sending it (null while it is still being written: the PDF takes a few seconds). */
export async function downloadRoadbook(id: string, d: Direction, ext: "pdf" | "xlsx", onProgress?: (share: number | null) => void) {
  onProgress?.(null)
  const res = await fetch(`${P}/routes/${id}/roadbook.${ext}?${dir(d)}`, { cache: "no-store" })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body?.detail?.message || `HTTP ${res.status}`)
  }
  const size = Number(res.headers.get("content-length") ?? 0)
  let blob: Blob
  if (res.body && size > 0 && onProgress) {
    const reader = res.body.getReader()
    const parts: BlobPart[] = []
    let got = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      got += value.length
      onProgress(Math.min(1, got / size))
    }
    blob = new Blob(parts, { type: res.headers.get("content-type") ?? undefined })
  } else {
    blob = await res.blob()
  }
  onProgress?.(1)
  const cd = res.headers.get("content-disposition") ?? ""
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? `ARR.${ext}`
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export const LEVEL_COLOURS: Record<number, string> = {
  get 1() { return riskColor(1) }, get 2() { return riskColor(2) }, get 3() { return riskColor(3) }, get 4() { return riskColor(4) },
}
export const NO_LEVEL = "#64748b"
