"use client"

/**
 * ARR map of the Routes tab, always shown beside the list:
 *  - every route (thin, in its level colour, grey when not computed) — a click selects it;
 *  - the selected route: its sections coloured by level (1 green … 4 red, grey when not scored) once
 *    computed, else its road; its stops lettered A, B, C … in order; its black spots numbered as in the
 *    road-book — those that would touch on the screen are gathered in one bubble with their count (a
 *    click zooms in until they part); a click on a black spot zooms to it and shows its details;
 *  - the analyst's segments: a translucent indigo band (a colour neither the levels nor the map's roads
 *    use) with a tag at each end (A′, B′ …) — a click selects one;
 *  - while a segment is being placed: the points clicked so far (a click on the map = `onPick`).
 * Loaded with next/dynamic (ssr: false) — Leaflet needs `window`.
 */
import { useEffect, useRef } from "react"
import { useMapTiles, type LeafletTiles } from "@/hooks/use-map-tiles"
import { baseTileLayer } from "@/lib/map-layers"
import {
  LEVEL_COLOURS, NO_LEVEL, type BlackSpot, type LatLon, type RouteGeometry, type Section, type Segment, type Stop,
} from "@/lib/road-risk-api"
import { SEGMENT_COLOUR } from "./segment-colour"

const OTHER_ROUTE = "#64748b"          // the routes not chosen, once one is
const CAMEROON: LatLon = [5.5, 12.3]

export type PendingPoint = { lat: number; lon: number; label: string }

export default function ArrMap({
  overview, routeId, onRoute, sections, spots, stops, selected, focusSpot, onSelect, sectionLabel,
  segments, selectedSegment, onSegment, picking, pending, onPick, labels, editable = false, onMoveEnd, onSpot,
}: {
  overview: RouteGeometry[] | null
  routeId: string | null
  onRoute: (id: string) => void
  sections: Section[] | null
  spots: BlackSpot[]
  stops: Stop[]
  selected: number | null
  focusSpot: { id: string; n: number } | null
  onSelect: (index: number) => void
  sectionLabel: (s: Section) => string
  segments: Segment[]
  selectedSegment: string | null
  onSegment: (id: string) => void
  picking: boolean
  pending: PendingPoint[]
  onPick: (lat: number, lon: number) => void
  labels: { stop: (letter: string, label: string) => string; segment: (s: Segment) => string; drag?: string; spotGroup?: (n: number, from: number, to: number) => string }
  /** Segment ends can be dragged along the route (each drop: `onMoveEnd`). */
  editable?: boolean
  onMoveEnd?: (id: string, side: "from" | "to", lat: number, lon: number) => void
  /** A black spot clicked: its details are shown. */
  onSpot?: (id: string) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import("leaflet").Map | null>(null)
  const tileRef = useRef<import("leaflet").TileLayer | null>(null)
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null)
  // black spots: their own layer, the only one redrawn when the zoom changes
  const spotGroupRef = useRef<import("leaflet").LayerGroup | null>(null)
  const spotLayers = useRef<Map<string, import("leaflet").Marker>>(new Map())
  // the spot last zoomed to: never put back in a bubble while it is the one being looked at
  const focused = useRef<string | null>(null)
  const fitted = useRef<string>("")
  const tiles = useMapTiles()
  const tilesRef = useRef<LeafletTiles>(tiles)
  const props = useRef({ overview, routeId, onRoute, sections, spots, stops, selected, onSelect, sectionLabel,
    segments, selectedSegment, onSegment, picking, pending, onPick, labels, editable, onMoveEnd, onSpot })
  props.current = { overview, routeId, onRoute, sections, spots, stops, selected, onSelect, sectionLabel,
    segments, selectedSegment, onSegment, picking, pending, onPick, labels, editable, onMoveEnd, onSpot }

  const draw = (L: typeof import("leaflet")) => {
    const map = mapRef.current
    const group = layerRef.current
    if (!map || !group) return
    group.clearLayers()
    const p = props.current
    const interactive = !p.picking                              // while placing points, clicks go to the map

    // 1. every other route, a click selects it: its level colour while none is chosen; once one is,
    // the others turn thin and grey so the chosen one stands out
    for (const r of p.overview ?? []) {
      if (r.id === p.routeId || r.line.length < 2) continue
      const colour = p.routeId ? OTHER_ROUTE : r.level ? LEVEL_COLOURS[r.level] : NO_LEVEL
      L.polyline(r.line, { color: colour, weight: p.routeId ? 2.5 : 3, opacity: p.routeId ? 0.6 : 0.55, interactive })
        .bindTooltip(escapeHtml(r.name), { sticky: true, direction: "top" })
        .on("click", () => p.onRoute(r.id))
        .addTo(group)
    }

    // 2. the analyst's segments: a wide translucent band under the route
    for (const s of p.segments) {
      if (!s.geometry || s.geometry.length < 2) continue
      const on = s.id === p.selectedSegment
      L.polyline(s.geometry, { color: SEGMENT_COLOUR, weight: on ? 22 : 18, opacity: on ? 0.42 : 0.24, interactive, lineCap: "butt" })
        .bindTooltip(escapeHtml(p.labels.segment(s)), { sticky: true, direction: "top" })
        .on("click", () => p.onSegment(s.id))
        .addTo(group)
    }

    // 3. the selected route: sections by level once computed, else its road
    const all: LatLon[] = []
    // a dark outline all along the chosen route, under its sections
    const chosen = p.sections?.length ? p.sections.map((x) => x.geometry).filter((g) => g.length > 1)
      : (() => { const r = p.overview?.find((x) => x.id === p.routeId); return r && r.line.length > 1 ? [r.line] : [] })()
    for (const g of chosen) L.polyline(g, { color: "#0f172a", weight: 13, opacity: 0.85, interactive: false }).addTo(group)
    if (p.sections?.length) {
      p.sections.forEach((s) => {
        if (s.geometry.length < 2) return
        all.push(...s.geometry)
        const colour = s.level ? LEVEL_COLOURS[s.level] : NO_LEVEL
        const on = p.selected === s.index
        L.polyline(s.geometry, { color: "#ffffff", weight: on ? 12 : 9, opacity: 1, interactive: false }).addTo(group)
        L.polyline(s.geometry, { color: colour, weight: on ? 8 : 6, opacity: 1, interactive })
          .bindTooltip(p.sectionLabel(s), { sticky: true, direction: "top" })
          .on("click", () => p.onSelect(s.index))
          .addTo(group)
        L.circleMarker(s.geometry[0], { radius: 3, color: "#111827", weight: 1, fillColor: "#ffffff", fillOpacity: 1, interactive: false }).addTo(group)
      })
    } else {
      const r = p.overview?.find((x) => x.id === p.routeId)
      if (r && r.line.length >= 2) {
        all.push(...r.line)
        L.polyline(r.line, { color: "#ffffff", weight: 9, opacity: 0.95, interactive: false }).addTo(group)
        L.polyline(r.line, { color: "#334155", weight: 5, opacity: 1, interactive: false }).addTo(group)
      }
    }

    // segment ends: a tag with their name (A′ …); draggable along the route when editing is allowed
    for (const s of p.segments) {
      for (const side of ["from", "to"] as const) {
        const end = s[side]
        const drag = !!p.editable && !p.picking && !!p.onMoveEnd
        const m = L.marker([end.lat, end.lon], {
          icon: L.divIcon({ className: "", iconSize: [0, 0], html: tag(end.label || "·", SEGMENT_COLOUR, drag) }),
          interactive, keyboard: false, draggable: drag,
        }).on("click", () => p.onSegment(s.id))
        if (drag) {
          m.bindTooltip(escapeHtml(p.labels.drag ?? ""), { direction: "top", offset: [0, -24] })
          m.on("dragend", () => { const ll = m.getLatLng(); props.current.onMoveEnd?.(s.id, side, ll.lat, ll.lng) })
        }
        m.addTo(group)
      }
    }

    // 4. stops, lettered in the order travelled
    p.stops.forEach((s, i) => {
      const letter = String.fromCharCode(65 + (i % 26))
      L.marker([s.lat, s.lon], {
        icon: L.divIcon({ className: "", iconSize: [0, 0], html: stopIcon(letter) }),
        interactive, keyboard: false,
      }).bindTooltip(escapeHtml(p.labels.stop(letter, s.label || `${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}`)), { direction: "top", offset: [0, -10] })
        .addTo(group)
    })

    // 5. the points of the segment being placed
    for (const pt of p.pending) {
      L.marker([pt.lat, pt.lon], {
        icon: L.divIcon({ className: "", iconSize: [0, 0], html: tag(pt.label, "#c026d3") }), interactive: false,
      }).addTo(group)
    }

    const key = p.routeId ? `${p.routeId}#${all.length}` : `all#${(p.overview ?? []).length}`
    if (fitted.current !== key) {
      const stopsPts: LatLon[] = p.stops.map((x) => [x.lat, x.lon])
      const pts: LatLon[] = all.length > 1 ? all : p.routeId && stopsPts.length > 1 ? stopsPts : (p.overview ?? []).flatMap((r) => r.line)
      if (pts.length > 1) {
        fitted.current = key
        focused.current = null
        map.fitBounds(L.latLngBounds(pts), { padding: [24, 24] })
      }
    }
    drawSpots(L)
  }

  /** The black spots at the zoom shown: alone with their number, or gathered in a bubble with their count. */
  const drawSpots = (L: typeof import("leaflet")) => {
    const map = mapRef.current
    const layer = spotGroupRef.current
    if (!map || !layer) return
    layer.clearLayers()
    spotLayers.current.clear()
    const p = props.current
    const interactive = !p.picking
    const z = map.getZoom()
    let n = 0
    const shown = p.spots.flatMap((sp) => (sp.hidden ? [] : [{ sp, n: (n += 1), at: map.project([sp.latitude, sp.longitude], z) }]))
    for (const g of groupSpots(shown, z >= SPOT_ALONE_ZOOM ? 0 : SPOT_GAP_PX, focused.current)) {
      if (g.length === 1) {
        const { sp, n: num } = g[0]
        const m = L.marker([sp.latitude, sp.longitude], {
          icon: L.divIcon({ className: "", iconSize: [0, 0], html: spotPill(num, sp.id === focused.current) }),
          interactive, keyboard: false, riseOnHover: true, zIndexOffset: sp.id === focused.current ? 1000 : 500,
        })
          .bindTooltip(`<b>${num} · km ${sp.km.toFixed(1)}</b><br/>${escapeHtml(sp.label)}`, { direction: "top", offset: [0, -8] })
          .on("click", (e) => { L.DomEvent.stopPropagation(e); zoomToSpot(sp); props.current.onSpot?.(sp.id) })
          .addTo(layer)
        spotLayers.current.set(sp.id, m)
        continue
      }
      // a bubble stands on one of its own spots (the middle one along the route): always on the road
      const mid = [...g].sort((a, b) => a.sp.km - b.sp.km)[Math.floor(g.length / 2)].sp
      const kms = g.map((x) => x.sp.km)
      L.marker([mid.latitude, mid.longitude], {
        icon: L.divIcon({ className: "", iconSize: [0, 0], html: spotBubble(g.length) }),
        interactive, keyboard: false, riseOnHover: true, zIndexOffset: 400,
      })
        .bindTooltip(escapeHtml(p.labels.spotGroup?.(g.length, Math.min(...kms), Math.max(...kms)) ?? String(g.length)),
          { direction: "top", offset: [0, -16] })
        .on("click", (e) => {
          L.DomEvent.stopPropagation(e)
          const b = L.latLngBounds(g.map((x) => [x.sp.latitude, x.sp.longitude] as LatLon))
          // at least two levels closer: a long bubble would otherwise only be centred
          const to = Math.min(Math.max(map.getBoundsZoom(b, false, L.point(48, 48)), z + 2), SPOT_ALONE_ZOOM)
          map.setView(b.getCenter(), to)
        })
        .addTo(layer)
    }
  }

  /** Zooms to a black spot, set left of the details card that covers the right of a wide map. */
  const zoomToSpot = (sp: { id: string; latitude: number; longitude: number }) => {
    const map = mapRef.current
    if (!map) return
    focused.current = sp.id
    const z = Math.max(map.getZoom(), SPOT_ZOOM)
    const wide = map.getSize().x >= 640 && !!props.current.onSpot
    const at = map.project([sp.latitude, sp.longitude], z).add([wide ? CARD_PX / 2 : 0, 0])
    if (z === map.getZoom()) import("leaflet").then((L) => drawSpots(L))      // no zoom, so no "zoomend" to redraw them
    map.setView(map.unproject(at, z), z)
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    let cancelled = false
    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return
      const map = L.map(containerRef.current, { center: CAMEROON, zoom: 6, zoomControl: true })
      mapRef.current = map
      tileRef.current = makeTileLayer(L, tilesRef.current).addTo(map)
      layerRef.current = L.layerGroup().addTo(map)
      spotGroupRef.current = L.layerGroup().addTo(map)
      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        if (props.current.picking) props.current.onPick(e.latlng.lat, e.latlng.lng)
      })
      map.on("zoomend", () => drawSpots(L))           // bubbles open and close with the zoom
      draw(L)
    })
    return () => {
      cancelled = true
      mapRef.current?.remove()
      mapRef.current = null
      tileRef.current = null
      layerRef.current = null
      spotGroupRef.current = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    tilesRef.current = tiles
    const map = mapRef.current
    if (!map) return
    import("leaflet").then((L) => {
      if (mapRef.current !== map) return
      const prev = tileRef.current
      const layer = makeTileLayer(L, tiles).addTo(map)
      layer.bringToBack()
      tileRef.current = layer
      if (prev) map.removeLayer(prev)
    })
  }, [tiles])

  useEffect(() => {
    if (!mapRef.current) return
    import("leaflet").then((L) => draw(L))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overview, routeId, sections, spots, stops, selected, segments, selectedSegment, picking, pending])

  // placing a segment: a crosshair (inline: Leaflet's grab cursor would win over a class)
  useEffect(() => {
    if (containerRef.current) containerRef.current.style.cursor = picking ? "crosshair" : ""
  }, [picking])

  // Zoom on the selected section
  useEffect(() => {
    const map = mapRef.current
    if (!map || selected == null) return
    const s = sections?.find((x) => x.index === selected)
    if (!s || s.geometry.length < 2) return
    import("leaflet").then((L) => map.fitBounds(L.latLngBounds(s.geometry), { padding: [40, 40], maxZoom: 15 }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])

  // Zoom on the selected segment
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedSegment) return
    const s = segments.find((x) => x.id === selectedSegment)
    if (!s?.geometry || s.geometry.length < 2) return
    import("leaflet").then((L) => map.fitBounds(L.latLngBounds(s.geometry!), { padding: [48, 48], maxZoom: 15 }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSegment])

  // Zoom on a black spot picked in the list
  useEffect(() => {
    const map = mapRef.current
    if (!map || !focusSpot) return
    const sp = spots.find((x) => x.id === focusSpot.id)
    if (!sp) return
    zoomToSpot(sp)
    // its marker is drawn once the zoom is done (it may come out of a bubble)
    const show = window.setTimeout(() => spotLayers.current.get(sp.id)?.openTooltip(), 450)
    return () => window.clearTimeout(show)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSpot])

  return (
    <>
      <link rel="stylesheet" href="/vendor/leaflet/leaflet.css" />
      <div ref={containerRef} className="relative z-0 h-full w-full" />
    </>
  )
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string))
}

/** A label tag pinned on a point of the route (segment ends, points being placed). */
function tag(text: string, colour: string, grab = false): string {
  return `<div style="transform:translate(-50%,-100%);margin-top:-6px;display:inline-block;white-space:nowrap;${grab ? "cursor:grab;" : ""}`
    + `background:#fff;border:2px solid ${colour};color:${colour};border-radius:6px;padding:0 6px;`
    + `font:700 12px/18px system-ui;box-shadow:0 1px 3px rgba(0,0,0,.25)">${escapeHtml(text)}</div>`
    + `<div style="position:absolute;left:-5px;top:-5px;width:10px;height:10px;border-radius:50%;background:${colour};border:2px solid #fff"></div>`
}

const SPOT_ZOOM = 17               // a black spot clicked is seen from this close
const SPOT_ALONE_ZOOM = 17         // from this zoom no black spot is put in a bubble
const SPOT_GAP_PX = 44             // two markers are never closer than this on the screen
const CARD_PX = 320                // the details card over the right of the map (page.tsx: sm:w-80)

type Spot = { sp: BlackSpot; n: number; at: { x: number; y: number } }

/** Gathers the spots whose markers would touch: each joins the nearest group begun within `gap` pixels,
 * or begins one. `alone` (the spot being looked at) stays by itself. */
function groupSpots(spots: Spot[], gap: number, alone: string | null): Spot[][] {
  if (gap <= 0) return spots.map((s) => [s])
  const groups: Spot[][] = []
  const grid = new Map<string, Spot[][]>()
  for (const s of spots) {
    if (s.sp.id === alone) { groups.push([s]); continue }
    const gx = Math.floor(s.at.x / gap), gy = Math.floor(s.at.y / gap)
    let best: Spot[] | null = null, bestD = gap * gap
    for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) {
      for (const g of grid.get(`${i}:${j}`) ?? []) {
        const d = (g[0].at.x - s.at.x) ** 2 + (g[0].at.y - s.at.y) ** 2
        if (d < bestD) { best = g; bestD = d }
      }
    }
    if (best) { best.push(s); continue }
    const g = [s]
    groups.push(g)
    const key = `${gx}:${gy}`
    grid.set(key, [...(grid.get(key) ?? []), g])
  }
  return groups
}

/** A black spot, numbered as in the road-book: a dark pill as wide as its number (1 … 131 …). */
function spotPill(n: number, on = false): string {
  return `<div style="transform:translate(-50%,-50%);display:inline-block;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;cursor:pointer;`
    + `border-radius:10px;background:#111827;border:2px solid #fff;box-shadow:${on ? "0 0 0 3px #FFC400," : ""}0 1px 3px rgba(0,0,0,.4);`
    + `color:#fff;font:700 11px/16px system-ui;text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums">${n}</div>`
}

/** Black spots too close to be told apart: a disc with how many, in a dashed ring (as on the risk map). */
function spotBubble(count: number): string {
  const disc = count >= 100 ? 34 : count >= 10 ? 28 : 24
  const size = disc + 10
  return `<div style="width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;box-sizing:border-box;border-radius:50%;`
    + `border:2px dashed #111827;background:rgba(255,255,255,.75);display:flex;align-items:center;justify-content:center;cursor:pointer">`
    + `<div style="width:${disc}px;height:${disc}px;box-sizing:border-box;border-radius:50%;background:#111827;border:2px solid #fff;color:#fff;`
    + `font:700 12px/1 system-ui;display:flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums">${count}</div></div>`
}

/** A stop: its letter in a dark disc. */
function stopIcon(letter: string): string {
  return `<div style="width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#0f172a;color:#fff;`
    + `border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35);font:700 11px/18px system-ui;text-align:center">${letter}</div>`
}

function makeTileLayer(L: typeof import("leaflet"), tiles: LeafletTiles) {
  return baseTileLayer(L, tiles)
}
