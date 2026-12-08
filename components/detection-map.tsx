"use client"

/**
 * Detection Map (Leaflet). Clusters are drawn as a dashed extent circle plus
 * a count badge — both clickable. Zoomed out, the clusters that would sit on
 * top of one another are gathered into one numbered bubble (as in the mobile
 * app): the bubble counts the clusters it holds, a click zooms into them, and
 * the clusters stand alone again from GROUP_MAX_ZOOM. A cluster on its own is a
 * plain dot until BADGE_ZOOM. Selecting a cluster flies to its extent,
 * fades the other clusters and splits it into its member detections
 * (numbered, coloured per detection type, fanned out when they share a
 * position). Clicking a detection selects it; clicking the empty map calls
 * `onMapClick` (the page resets the selection).
 */
import { useEffect, useRef, useState } from "react"
import { useMapTiles, type LeafletTiles } from "@/hooks/use-map-tiles"
import { subtypeText, useI18n } from "@/lib/i18n"
import type { ApiDetection, ClusterOut } from "@/lib/api"
import { DEGRADED_ROAD_COLOR, kindOf } from "@/lib/hazard-kind"

export const DETECTION_TYPE_COLORS: Record<string, string> = {
  pothole:      "#ef4444",
  traffic_sign: "#3b82f6",
  speed_bump:   "#f59e0b",
  speed_hump:   "#f97316",
  parked_vehicle: "#0ea5e9",
  degraded_road: DEGRADED_ROAD_COLOR,
  default:      "#8b5cf6",
}
/** Colour of a type — of a degraded road when the subtype says so (lib/hazard-kind). */
export const detectionTypeColor = (type: string, subtype?: string | null) =>
  DETECTION_TYPE_COLORS[kindOf(type, subtype)] ?? DETECTION_TYPE_COLORS.default

const NO_ALTERNATIVES: [number, number][][] = []
const NO_DETECTIONS: ApiDetection[] = []

interface DetectionMapProps {
  clusters:                  ClusterOut[]
  radiusM?:                  number
  onClusterClick:            (c: ClusterOut) => void
  selectedCluster?:          ClusterOut | null
  /** Members of the selected cluster, in display order (marker n = index + 1). */
  expandedDetections?:       ApiDetection[]
  onDetectionClick?:         (d: ApiDetection) => void
  selectedDetectionId?:      string | null
  /** Click on the map background (not on a cluster or detection). */
  onMapClick?:               () => void
  /** Readable cluster names for the tooltips (cluster_id → label). */
  clusterTitles?:            Record<number, string>
  /** Searched route (lat, lon) — drawn under the clusters; alternatives dashed. */
  route?:                    [number, number][] | null
  alternatives?:             [number, number][][]
  routeLabels?:              { start: string; end: string }
  /** Risk along the route: coloured sections over it and black-spot markers (tooltips are HTML). */
  routeRisk?:                RouteRiskLayer | null
  /** ARR segments (road risk assessment): coloured by level in an indigo band, end tags; while one is
   * being plotted, its route and the points clicked (map clicks go to `onArrPick`). */
  arrSegments?:              ArrSegmentLayer | null
  /** The followed network (national triangle + ARR itineraries), drawn faintly under the clusters. */
  network?:                  [number, number][][] | null
  onArrSegment?:             (id: string) => void
  onArrPick?:                (lat: number, lon: number) => void
  /** Zoom to a risk section / spot / zone by id (n: bump to re-focus the same one). */
  riskFocus?:                { id: string; n: number } | null
  /** A risk section clicked on the map (its id, "sec:N"). */
  onRiskSection?:            (id: string) => void
}

export interface ArrSegmentLayer {
  segments: { id: string; geometry: [number, number][]; color: string; tooltip: string; ends: { lat: number; lon: number; label: string }[] }[]
  routeLine?: [number, number][] | null
  pending?: { lat: number; lon: number; label: string }[]
  picking?: boolean
  focus?: { id: string; n: number } | null
}

export interface RouteRiskLayer {
  /** Sections by level (clickable: `onRiskSection`); `noData` drawn thin and grey. */
  sections: { id: string; geometry: [number, number][]; color: string; noData?: boolean; tooltip: string }[]
  /** Where exceptions happened (150 m zones): colour = worst severity, weight = how many times. Shown
   * from ZONE_ZOOM, or on the selected section. */
  zones?: { id: string; geometry: [number, number][]; color: string; weight: number; count: number; section: string | null; tooltip: string }[]
  spots: { id: string; lat: number; lon: number; color: string; tooltip: string }[]
  /** The section chosen: outlined, the others faded, its zones always shown. */
  selected?: string | null
}

const ZONE_ZOOM = 11          // exception zones on every section from this zoom (before: the chosen section's only)
const ZONE_COUNT_ZOOM = 13    // their count written on them from this zoom

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// Radius based on actual spread of detections from centroid, min 80m
function clusterDisplayRadius(c: ClusterOut): number {
  const coords = c.detection_coords ?? []
  if (coords.length === 0) return 80
  const maxDist = Math.max(...coords.map(([lat, lon]) =>
    haversineM(c.centroid_lat, c.centroid_lon, lat, lon)
  ))
  return Math.max(maxDist * 1.3, 80)
}

const GROUP_GAP_PX = 64      // two bubbles are never closer than this on the screen
const GROUP_MAX_ZOOM = 16    // from this zoom every cluster stands alone
const BADGE_ZOOM = 13        // a lone cluster is a dot below this zoom, its count badge from it

interface ClusterGroup { lat: number; lon: number; members: ClusterOut[]; x: number; y: number }

/**
 * Gathers the clusters whose markers would overlap at this zoom: each cluster joins the nearest group
 * started within GROUP_GAP_PX of it, or starts one. Screen distances at a zoom do not change when the
 * map is moved, so the groups only change with the zoom. `alone` (the open cluster) is never grouped.
 */
function groupClusters(
  clusters: ClusterOut[], project: (lat: number, lon: number) => { x: number; y: number }, alone: number | null,
): { singles: ClusterOut[]; groups: ClusterGroup[] } {
  const grid = new Map<string, ClusterGroup[]>()
  const all: ClusterGroup[] = []
  const singles: ClusterOut[] = []
  for (const c of clusters) {
    if (c.cluster_id === alone) { singles.push(c); continue }
    const { x, y } = project(c.centroid_lat, c.centroid_lon)
    const gx = Math.floor(x / GROUP_GAP_PX), gy = Math.floor(y / GROUP_GAP_PX)
    let best: ClusterGroup | null = null, bestD = GROUP_GAP_PX * GROUP_GAP_PX
    for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) {
      for (const g of grid.get(`${i}:${j}`) ?? []) {
        const d = (g.x - x) ** 2 + (g.y - y) ** 2
        if (d < bestD) { best = g; bestD = d }
      }
    }
    if (best) { best.members.push(c); continue }
    const g: ClusterGroup = { lat: 0, lon: 0, members: [c], x, y }
    all.push(g)
    const key = `${gx}:${gy}`
    grid.set(key, [...(grid.get(key) ?? []), g])
  }
  const groups: ClusterGroup[] = []
  for (const g of all) {
    if (g.members.length === 1) { singles.push(g.members[0]); continue }
    g.lat = g.members.reduce((a, c) => a + c.centroid_lat, 0) / g.members.length
    g.lon = g.members.reduce((a, c) => a + c.centroid_lon, 0) / g.members.length
    groups.push(g)
  }
  return { singles, groups }
}

/** The bubble of a group: a disc with the number of clusters, inside a dashed ring. */
function groupBubble(count: number, colour: string, faded: boolean): { html: string; size: number } {
  const disc = count >= 100 ? 40 : count >= 10 ? 34 : 28
  const size = disc + 14
  const text = count >= 1000 ? `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(count)
  return {
    size,
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;border:2px dashed ${colour};background:${colour}2e;`
      + `display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:${faded ? 0.45 : 1}">`
      + `<div style="width:${disc}px;height:${disc}px;border-radius:50%;background:${colour};color:#fff;border:2px solid #fff;`
      + `display:flex;align-items:center;justify-content:center;font:700 ${count >= 100 ? 12 : 13}px/1 system-ui,sans-serif;`
      + `box-shadow:0 2px 6px rgba(0,0,0,.35)">${text}</div></div>`,
  }
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export default function DetectionMap({
  clusters,
  onClusterClick,
  selectedCluster,
  expandedDetections = NO_DETECTIONS,
  onDetectionClick,
  selectedDetectionId = null,
  onMapClick,
  clusterTitles,
  route = null,
  alternatives = NO_ALTERNATIVES,
  routeLabels,
  routeRisk = null,
  riskFocus = null,
  onRiskSection,
  arrSegments = null,
  network = null,
  onArrSegment,
  onArrPick,
}: DetectionMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef       = useRef<import("leaflet").Map | null>(null)
  const tileLayerRef = useRef<import("leaflet").TileLayer | null>(null)
  const routeLayerRef = useRef<import("leaflet").LayerGroup | null>(null)
  const clusterLayerRef = useRef<import("leaflet").LayerGroup | null>(null)
  const detLayerRef = useRef<import("leaflet").LayerGroup | null>(null)
  const riskLayerRef = useRef<import("leaflet").LayerGroup | null>(null)
  const riskShapes = useRef(new Map<string, import("leaflet").Polyline | import("leaflet").CircleMarker>())
  // A focus asked before the risk layer is drawn (it is drawn asynchronously): applied after the draw.
  const pendingRiskFocus = useRef<string | null>(null)
  const zoneVisibility = useRef<(() => void) | null>(null)
  const focusedZone = useRef<string | null>(null)
  const zoomToRisk = (id: string) => {
    const map = mapRef.current
    const s = riskShapes.current.get(id)
    if (!map || !s) return false
    if (id.startsWith("zone:")) { focusedZone.current = id; zoneVisibility.current?.() }
    // centred on the map as it is once the page has settled (choosing a section opens its card beside
    // the map, which changes the map's height): fitted now, and again if the map is resized just after
    const fit = () => {
      map.invalidateSize({ pan: false })
      if ("getRadius" in s) map.setView(s.getLatLng(), Math.max(map.getZoom(), 16), { animate: false })
      else map.fitBounds(s.getBounds(), { padding: [40, 40], maxZoom: id.startsWith("zone:") ? 17 : 15, animate: false })
    }
    refit.current = { fit, until: Date.now() + 1500 }
    requestAnimationFrame(() => {
      fit()
      if (map.hasLayer(s)) s.openTooltip()
    })
    return true
  }
  // the last focus, fitted again when the map's size changes within a moment of it
  const refit = useRef<{ fit: () => void; until: number } | null>(null)
  const onRiskSectionRef = useRef(onRiskSection)
  onRiskSectionRef.current = onRiskSection
  const [mapReady, setMapReady] = useState(false)
  const routeRef = useRef(route)
  routeRef.current = route
  const { t, lang } = useI18n()
  const tRef = useRef(t)
  tRef.current = t
  // Handlers through refs: the Leaflet layers are not rebuilt when they change.
  const onClusterClickRef = useRef(onClusterClick)
  onClusterClickRef.current = onClusterClick
  const onDetectionClickRef = useRef(onDetectionClick)
  onDetectionClickRef.current = onDetectionClick
  const onMapClickRef = useRef(onMapClick)
  onMapClickRef.current = onMapClick
  const arrRef = useRef({ arrSegments, onArrSegment, onArrPick })
  arrRef.current = { arrSegments, onArrSegment, onArrPick }
  const arrLayerRef = useRef<import("leaflet").LayerGroup | null>(null)
  const networkLayerRef = useRef<import("leaflet").LayerGroup | null>(null)
  // Per-user base map (admin-controlled OSM URL or Google tiles).
  const tiles = useMapTiles()
  const tilesRef = useRef<LeafletTiles>(tiles)

  // Swap the base layer when the tile config arrives/changes (overlays stay).
  useEffect(() => {
    tilesRef.current = tiles
    const map = mapRef.current
    if (!map) return
    import("leaflet").then((L) => {
      if (mapRef.current !== map) return
      const prev = tileLayerRef.current
      const layer = makeTileLayer(L, tiles).addTo(map)
      layer.bringToBack()
      tileLayerRef.current = layer
      if (prev) map.removeLayer(prev)
    })
  }, [tiles])

  // init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    let cancelled = false
    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (L.Icon.Default.prototype as any)._getIconUrl
      const map = L.map(containerRef.current, { center: [4.5, 11.5], zoom: 6 })
      mapRef.current = map
      tileLayerRef.current = makeTileLayer(L, tilesRef.current).addTo(map)
      clusterLayerRef.current = L.layerGroup().addTo(map)
      detLayerRef.current = L.layerGroup().addTo(map)
      // the map's box changes with the page (panels opening beside it): Leaflet must know its real size,
      // or a view is centred on the old one (the place shown low on the map)
      const box = containerRef.current
      const observer = new ResizeObserver(() => {
        if (mapRef.current !== map) return
        map.invalidateSize({ pan: false })
        const r = refit.current
        if (r && Date.now() < r.until) r.fit()
      })
      observer.observe(box)
      map.once("unload", () => observer.disconnect())
      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        const a = arrRef.current
        if (a.arrSegments?.picking && a.onArrPick) { a.onArrPick(e.latlng.lat, e.latlng.lng); return }
        onMapClickRef.current?.()
      })
      setMapReady(true)
    })
    return () => {
      cancelled = true
      mapRef.current?.remove(); mapRef.current = null; tileLayerRef.current = null
      routeLayerRef.current = null; clusterLayerRef.current = null; detLayerRef.current = null
    }
  }, [])

  const selectedId = selectedCluster?.cluster_id ?? null
  const split = selectedId != null && expandedDetections.length > 0

  // Clusters: extent circle + count badge, both clickable; gathered into numbered bubbles where they
  // would overlap at the current zoom (redrawn when the zoom changes). Others fade while one is open.
  useEffect(() => {
    if (!mapReady) return
    let cancelled = false
    let off: (() => void) | null = null
    import("leaflet").then((L) => {
      const map = mapRef.current
      const group = clusterLayerRef.current
      if (cancelled || !map || !group) return

      const drawCluster = (c: ClusterOut, zoom: number) => {
        const t = tRef.current
        const isSelected = selectedId === c.cluster_id
        const faded = selectedId != null && !isSelected
        const color = c.is_resolved ? "#22c55e" : isSelected ? "#6366f1" : "#f97316"
        const radius = clusterDisplayRadius(c)
        const title = clusterTitles?.[c.cluster_id] ?? t("pmap.cluster.title", { id: c.cluster_id })
        const tip = `<b>${escapeHtml(title)}</b><br/>${c.is_resolved ? t("pmap.detMap.resolved") : t("pmap.detMap.active")} · ${t(c.count === 1 ? "pmap.cluster.detectionOne" : "pmap.cluster.detectionMany", { count: c.count })}${isSelected ? "" : `<br/><i>${t("pmap.detMap.clickToSplit")}</i>`}`
        const select = (e: import("leaflet").LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e)
          onClusterClickRef.current(c)
        }

        const boundary = L.circle([c.centroid_lat, c.centroid_lon], {
          radius,
          color,
          weight: isSelected ? 3 : 2,
          dashArray: "8 6",
          opacity: faded ? 0.35 : 1,
          fillColor: color,
          fillOpacity: faded ? 0.03 : isSelected ? 0.06 : 0.1,
          bubblingMouseEvents: false,
        }).addTo(group)
        boundary.bindTooltip(tip, { direction: "top", sticky: true })
        boundary.on("click", select)

        // The badge of the open cluster gives way to its detections.
        if (isSelected && split) return
        // far out a lone cluster is a dot (its extent is too small to see); closer, the badge with its count
        const dot = zoom < BADGE_ZOOM && !isSelected
        const badge = L.marker([c.centroid_lat, c.centroid_lon], {
          icon: dot ? L.divIcon({
            className: "",
            html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2px solid #fff;
              cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>`,
            iconSize: [14, 14],
            iconAnchor: [7, 7],
          }) : L.divIcon({
            className: "",
            html: `<div style="background:${color};color:#fff;font-weight:700;font-size:12px;
              border:2px solid #fff;border-radius:12px;padding:2px 8px;cursor:pointer;
              box-shadow:0 2px 6px rgba(0,0,0,0.35);white-space:nowrap;display:inline-block;
              transform:translate(-50%,-50%);">${c.count}</div>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          }),
          opacity: faded ? 0.45 : 1,
          zIndexOffset: isSelected ? 2000 : faded ? 0 : 1000,
          bubblingMouseEvents: false,
        }).addTo(group)
        badge.bindTooltip(tip, { direction: "top", offset: [0, -12] })
        badge.on("click", select)
      }

      const drawGroup = (g: ClusterGroup, zoom: number) => {
        const t = tRef.current
        const n = g.members.length
        const detections = g.members.reduce((a, c) => a + c.count, 0)
        const colour = g.members.every((c) => c.is_resolved) ? "#22c55e" : "#f97316"
        const { html, size } = groupBubble(n, colour, selectedId != null)
        const m = L.marker([g.lat, g.lon], {
          icon: L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }),
          zIndexOffset: 500 + Math.min(n, 400),
          bubblingMouseEvents: false,
        }).addTo(group)
        m.bindTooltip(`<b>${t("pmap.detMap.group", { n })}</b><br/>${t(detections === 1 ? "pmap.cluster.detectionOne" : "pmap.cluster.detectionMany", { count: detections })}<br/><i>${t("pmap.detMap.groupZoom")}</i>`,
          { direction: "top", offset: [0, -size / 2] })
        m.on("click", (e) => {
          L.DomEvent.stopPropagation(e)
          const b = L.latLngBounds(g.members.map((c) => [c.centroid_lat, c.centroid_lon] as [number, number]))
          // always closer than now, and never past the zoom where the clusters stand alone
          const target = Math.min(GROUP_MAX_ZOOM, Math.max(zoom + 1, map.getBoundsZoom(b.pad(0.25))))
          map.flyTo(b.getCenter(), target, { duration: 0.5 })
        })
      }

      const draw = () => {
        group.clearLayers()
        const zoom = map.getZoom()
        if (zoom >= GROUP_MAX_ZOOM) { clusters.forEach((c) => drawCluster(c, zoom)); return }
        const { singles, groups } = groupClusters(clusters, (lat, lon) => map.project([lat, lon], zoom), selectedId)
        groups.forEach((g) => drawGroup(g, zoom))
        singles.forEach((c) => drawCluster(c, zoom))
      }
      draw()
      map.on("zoomend", draw)
      off = () => map.off("zoomend", draw)
    })
    return () => { cancelled = true; off?.() }
  }, [mapReady, clusters, selectedId, split, clusterTitles])

  // Members of the open cluster: numbered pins coloured per type; same-position pins fan out.
  useEffect(() => {
    if (!mapReady) return
    import("leaflet").then((L) => {
      const group = detLayerRef.current
      if (!group) return
      group.clearLayers()
      const t = tRef.current
      const located = expandedDetections
        .map((d, i) => ({ d, n: i + 1 }))
        .filter(({ d }) => d.latitude != null && d.longitude != null)
      const stacks = new Map<string, number>()
      const slot = new Map<string, number>()
      for (const { d } of located) {
        const k = `${d.latitude!.toFixed(5)},${d.longitude!.toFixed(5)}`
        stacks.set(k, (stacks.get(k) ?? 0) + 1)
      }
      for (const { d, n } of located) {
        const k = `${d.latitude!.toFixed(5)},${d.longitude!.toFixed(5)}`
        const total = stacks.get(k)!
        const j = slot.get(k) ?? 0
        slot.set(k, j + 1)
        const ring = total > 1 ? Math.min(14 + total * 2, 40) : 0
        const ang = (2 * Math.PI * j) / total - Math.PI / 2
        const dx = ring * Math.cos(ang), dy = ring * Math.sin(ang)
        const selected = d.id === selectedDetectionId
        const color = detectionTypeColor(d.type, d.subtype)
        const size = selected ? 30 : 24
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};color:#fff;
            display:flex;align-items:center;justify-content:center;font:700 11px/1 sans-serif;cursor:pointer;
            border:2px solid #fff;box-shadow:${selected ? "0 0 0 3px #6366f1," : ""}0 2px 6px rgba(0,0,0,0.45);">${n}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2 - dx, size / 2 - dy],
        })
        const kind = kindOf(d.type, d.subtype)                 // a degraded road reads as such, not "pothole"
        const typeKey = `pmap.type.${kind}`
        const typeText = t(typeKey) === typeKey ? kind.replace(/_/g, " ") : t(typeKey)
        const sub = d.subtype && kind === d.type ? ` · ${escapeHtml(subtypeText(d.type, d.subtype, lang))}` : ""
        const m = L.marker([d.latitude!, d.longitude!], {
          icon,
          zIndexOffset: selected ? 4000 : 3000,
          bubblingMouseEvents: false,
        }).addTo(group)
        m.bindTooltip(`<b>#${n} · ${escapeHtml(typeText)}</b>${sub}<br/>${t("pmap.detMap.confidence")}: ${Math.round(d.confidence * 100)}%`,
          { direction: "top", offset: [dx, dy - size / 2] })
        m.on("click", (e) => {
          L.DomEvent.stopPropagation(e)
          onDetectionClickRef.current?.(d)
        })
      }
    })
  }, [mapReady, expandedDetections, selectedDetectionId, lang])

  // View: all clusters (or the route) by default; the open cluster's extent when one is selected.
  const clusterKey = clusters.map((c) => c.cluster_id).join(",")
  const lastView = useRef<string | null>(null)
  useEffect(() => {
    if (!mapReady) return
    import("leaflet").then((L) => {
      const map = mapRef.current
      if (!map) return
      const sel = selectedId != null ? clusters.find((c) => c.cluster_id === selectedId) : null
      if (sel) {
        const view = `sel:${sel.cluster_id}:${expandedDetections.length}`
        if (lastView.current === view) return
        lastView.current = view
        // LatLng.toBounds needs no map (Circle.getBounds does: it throws when the circle is not on one).
        let b = L.latLng(sel.centroid_lat, sel.centroid_lon).toBounds(clusterDisplayRadius(sel) * 2)
        for (const d of expandedDetections) if (d.latitude != null && d.longitude != null) b = b.extend([d.latitude, d.longitude])
        map.flyToBounds(b, { padding: [60, 60], maxZoom: 18, duration: 0.6 })
        refit.current = { fit: () => map.fitBounds(b, { padding: [60, 60], maxZoom: 18, animate: false }), until: Date.now() + 1500 }
        return
      }
      // With a searched route the view is the route's (fitted when it is drawn, see below): the clusters
      // shown changing (a risk section chosen) must not pull the view away from the section.
      if (routeRef.current?.length) {
        const back = lastView.current?.startsWith("sel:")
        lastView.current = `route:${clusterKey}`
        if (back) map.flyToBounds(L.latLngBounds(routeRef.current), { padding: [36, 36], duration: 0.6 })
        return
      }
      const view = `all:${clusterKey}`
      if (lastView.current === view) return
      lastView.current = view
      const all = clusters.reduce(
        (b, c) => b.extend(L.latLng(c.centroid_lat, c.centroid_lon).toBounds(clusterDisplayRadius(c) * 2)),
        L.latLngBounds([] as [number, number][]),
      )
      if (all.isValid()) map.fitBounds(all, { padding: [48, 48] })
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, clusterKey, selectedId, expandedDetections.length])

  // Searched route: white casing + blue line, alternatives dashed, endpoints.
  useEffect(() => {
    if (!mapReady) return
    import("leaflet").then((L) => {
      const map = mapRef.current
      if (!map) return
      routeLayerRef.current?.remove()
      routeLayerRef.current = null
      if (!route || route.length < 2) return
      const group = L.layerGroup().addTo(map)
      routeLayerRef.current = group
      alternatives.forEach((alt) =>
        L.polyline(alt, { color: "#64748b", weight: 4, opacity: 0.45, dashArray: "6 6", interactive: false }).addTo(group))
      L.polyline(route, { color: "#ffffff", weight: 9, opacity: 0.9, interactive: false }).addTo(group)
      L.polyline(route, { color: "#2563eb", weight: 5, opacity: 0.85, interactive: false }).addTo(group)
      const pin = (p: [number, number], fill: string, label?: string) => {
        const m = L.circleMarker(p, { radius: 7, color: "#ffffff", weight: 3, fillColor: fill, fillOpacity: 1 }).addTo(group)
        if (label) m.bindTooltip(label, { direction: "top" })
      }
      pin(route[0], "#2563eb", routeLabels?.start)
      pin(route[route.length - 1], "#111827", routeLabels?.end)
      // Keep the clusters above the route lines.
      clusterLayerRef.current?.eachLayer((l) => (l as import("leaflet").Path).bringToFront?.())
      map.fitBounds(L.latLngBounds([...route, ...alternatives.flat()]), { padding: [36, 36] })
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, route, alternatives])

  // The followed network: thin and faint, under everything else
  useEffect(() => {
    if (!mapReady) return
    import("leaflet").then((L) => {
      const map = mapRef.current
      if (!map) return
      networkLayerRef.current?.remove()
      networkLayerRef.current = null
      if (!network?.length) return
      const group = L.layerGroup().addTo(map)
      networkLayerRef.current = group
      for (const line of network) {
        if (line.length < 2) continue
        L.polyline(line, { color: "#1d4ed8", weight: 5, opacity: 0.45, interactive: false, lineCap: "round" }).addTo(group)
      }
      group.eachLayer((l) => (l as import("leaflet").Path).bringToBack?.())
    })
  }, [mapReady, network])

  // ARR segments: the level colour inside an indigo band, a tag at each end; the route being plotted on
  useEffect(() => {
    if (!mapReady) return
    import("leaflet").then((L) => {
      const map = mapRef.current
      if (!map) return
      arrLayerRef.current?.remove()
      arrLayerRef.current = null
      const layer = arrSegments
      map.getContainer().style.cursor = layer?.picking ? "crosshair" : ""
      if (!layer) return
      const group = L.layerGroup().addTo(map)
      arrLayerRef.current = group
      const interactive = !layer.picking
      if (layer.routeLine && layer.routeLine.length > 1) {
        L.polyline(layer.routeLine, { color: "#ffffff", weight: 9, opacity: 0.9, interactive: false }).addTo(group)
        L.polyline(layer.routeLine, { color: "#334155", weight: 5, opacity: 0.9, interactive: false }).addTo(group)
      }
      for (const sg of layer.segments) {
        if (sg.geometry.length < 2) continue
        L.polyline(sg.geometry, { color: "#4f46e5", weight: 16, opacity: 0.28, interactive, lineCap: "butt" })
          .bindTooltip(sg.tooltip, { sticky: true }).on("click", () => arrRef.current.onArrSegment?.(sg.id)).addTo(group)
        L.polyline(sg.geometry, { color: sg.color, weight: 5, opacity: 1, interactive: false }).addTo(group)
        for (const e of sg.ends) {
          L.marker([e.lat, e.lon], { icon: L.divIcon({ className: "", iconSize: [0, 0], html: arrTag(e.label, "#4f46e5") }), interactive, keyboard: false })
            .on("click", () => arrRef.current.onArrSegment?.(sg.id)).addTo(group)
        }
      }
      for (const pt of layer.pending ?? []) {
        L.marker([pt.lat, pt.lon], { icon: L.divIcon({ className: "", iconSize: [0, 0], html: arrTag(pt.label, "#c026d3") }), interactive: false }).addTo(group)
      }
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, arrSegments])

  // fit the route being plotted, or a segment picked in the list
  const arrFitKey = useRef("")
  useEffect(() => {
    const map = mapRef.current
    if (!map || !arrSegments) return
    const line = arrSegments.routeLine
    const f = arrSegments.focus
    const key = f ? `seg:${f.id}:${f.n}` : line && line.length > 1 ? `route:${line.length}:${line[0]}` : ""
    if (!key || key === arrFitKey.current) return
    arrFitKey.current = key
    import("leaflet").then((L) => {
      const pts = f ? arrSegments.segments.find((s) => s.id === f.id)?.geometry : line
      if (pts && pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 15 })
    })
  }, [arrSegments])

  // Risk along the route: sections coloured by level over the blue line (click → the section's detail),
  // where exceptions happened over them (zoomed in, or on the chosen section), black spots on top.
  useEffect(() => {
    if (!mapReady) return
    let off: (() => void) | null = null
    import("leaflet").then((L) => {
      const map = mapRef.current
      if (!map) return
      riskLayerRef.current?.remove()
      riskLayerRef.current = null
      riskShapes.current.clear()
      zoneVisibility.current = null
      if (!routeRisk) return
      const group = L.layerGroup().addTo(map)
      riskLayerRef.current = group
      const chosen = routeRisk.selected ?? null
      const pick = (id: string) => (e: import("leaflet").LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e)
        onRiskSectionRef.current?.(id)
      }
      for (const sec of routeRisk.sections) {
        if (sec.geometry.length < 2) continue
        const isChosen = chosen === sec.id
        const faded = chosen != null && !isChosen
        if (isChosen) L.polyline(sec.geometry, { color: "#0f172a", weight: 13, opacity: 0.9, interactive: false }).addTo(group)
        L.polyline(sec.geometry, { color: "#ffffff", weight: sec.noData ? 7 : 10, opacity: faded ? 0.5 : 0.95, interactive: false }).addTo(group)
        const line = L.polyline(sec.geometry, {
          color: sec.color, weight: sec.noData ? 4 : 6, opacity: faded ? 0.45 : 1, bubblingMouseEvents: false,
        }).addTo(group)
        // a wide invisible band: easy to click
        L.polyline(sec.geometry, { color: "#000", weight: 18, opacity: 0, bubblingMouseEvents: false })
          .bindTooltip(sec.tooltip, { sticky: true }).on("click", pick(sec.id)).addTo(group)
        line.bindTooltip(sec.tooltip, { sticky: true }).on("click", pick(sec.id))
        riskShapes.current.set(sec.id, line)
      }

      // exception zones: drawn once, shown or hidden with the zoom
      const zoneGroup = L.layerGroup().addTo(group)
      const zones = (routeRisk.zones ?? []).filter((z) => z.geometry.length >= 2).map((z) => {
        const casing = L.polyline(z.geometry, { color: "#ffffff", weight: z.weight + 3, opacity: 0.95, interactive: false, lineCap: "butt" })
        const line = L.polyline(z.geometry, { color: z.color, weight: z.weight, opacity: 1, lineCap: "butt", bubblingMouseEvents: false })
          .bindTooltip(z.tooltip, { sticky: true })
        if (z.section) line.on("click", pick(z.section))
        const mid = z.geometry[Math.floor(z.geometry.length / 2)]
        const label = z.count > 1 ? L.marker(mid, {
          interactive: false, keyboard: false,
          icon: L.divIcon({ className: "", iconSize: [0, 0], html: zoneCount(z.count, z.color) }),
        }) : null
        riskShapes.current.set(z.id, line)
        return { z, casing, line, label }
      })
      const update = () => {
        const zoom = map.getZoom()
        for (const { z, casing, line, label } of zones) {
          const show = zoom >= ZONE_ZOOM || (chosen != null && z.section === chosen) || focusedZone.current === z.id
          const showCount = show && !!label && (zoom >= ZONE_COUNT_ZOOM || (chosen != null && z.section === chosen && zoom >= ZONE_COUNT_ZOOM - 1))
          for (const [l, on] of [[casing, show], [line, show], [label, showCount]] as const) {
            if (!l) continue
            if (on && !zoneGroup.hasLayer(l)) zoneGroup.addLayer(l)
            if (!on && zoneGroup.hasLayer(l)) zoneGroup.removeLayer(l)
          }
        }
      }
      update()
      zoneVisibility.current = update
      map.on("zoomend", update)
      off = () => map.off("zoomend", update)

      for (const sp of routeRisk.spots) {
        const m = L.circleMarker([sp.lat, sp.lon], { radius: 6, color: "#ffffff", weight: 2, fillColor: sp.color, fillOpacity: 1 })
          .addTo(group)
        m.bindTooltip(sp.tooltip, { direction: "top" })
        riskShapes.current.set(sp.id, m)
      }
      clusterLayerRef.current?.eachLayer((l) => (l as import("leaflet").Path).bringToFront?.())
      if (pendingRiskFocus.current && zoomToRisk(pendingRiskFocus.current)) pendingRiskFocus.current = null
    })
    return () => { off?.() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, routeRisk])

  useEffect(() => {
    if (!riskFocus) return
    pendingRiskFocus.current = zoomToRisk(riskFocus.id) ? null : riskFocus.id
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riskFocus])

  return (
    <>
      <link rel="stylesheet" href="/vendor/leaflet/leaflet.css" />
      <div className="relative w-full h-full">
        <div ref={containerRef} className="w-full h-full" />
        {(tiles.fallbackReason === "google_not_configured" || tiles.fallbackReason === "google_unavailable") && (
          <div className="pointer-events-none absolute bottom-2 right-2 z-[1000] rounded bg-background/85 px-2 py-0.5 text-[10px] text-muted-foreground shadow-sm">
            {t("pmap.common.googleFallback")}
          </div>
        )}
      </div>
    </>
  )
}

function makeTileLayer(L: typeof import("leaflet"), tiles: LeafletTiles) {
  return L.tileLayer(tiles.url, {
    subdomains: tiles.subdomains.length ? tiles.subdomains : undefined,
    attribution: tiles.attribution,
    maxZoom: tiles.maxZoom,
  })
}


/** A label tag pinned on a point (ARR segment ends, points being plotted). */
function arrTag(text: string, colour: string): string {
  const safe = text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string))
  return `<div style="transform:translate(-50%,-100%);margin-top:-6px;display:inline-block;white-space:nowrap;`
    + `background:#fff;border:2px solid ${colour};color:${colour};border-radius:6px;padding:0 6px;`
    + `font:700 12px/18px system-ui;box-shadow:0 1px 3px rgba(0,0,0,.25)">${safe}</div>`
    + `<div style="position:absolute;left:-5px;top:-5px;width:10px;height:10px;border-radius:50%;background:${colour};border:2px solid #fff"></div>`
}

/** The number of exceptions at one place, written on its zone. */
function zoneCount(n: number, colour: string): string {
  return `<div style="transform:translate(-50%,-50%);display:inline-block;min-width:18px;padding:0 5px;border-radius:9px;`
    + `background:#fff;border:2px solid ${colour};color:${colour};font:700 11px/14px system-ui;text-align:center;`
    + `box-shadow:0 1px 3px rgba(0,0,0,.3);pointer-events:none">${n}</div>`
}
