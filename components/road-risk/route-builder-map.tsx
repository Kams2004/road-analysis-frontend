"use client"

/**
 * Map of the route builder: a click adds a point (at the end, or where the analyst chose to insert
 * one); the points are lettered A, B, C … in order (start green, end dark, the stops between slate) and
 * can be dragged; the road through them, as routed, drawn in blue (dashed while it is being routed).
 * Loaded with next/dynamic (ssr: false) — Leaflet needs `window`.
 */
import { useEffect, useRef } from "react"
import { useMapTiles, type LeafletTiles } from "@/hooks/use-map-tiles"
import type { LatLon } from "@/lib/road-risk-api"

const CAMEROON: LatLon = [5.5, 12.3]

export type BuilderPoint = { lat: number; lon: number; label: string }

export default function RouteBuilderMap({ points, line, routing, onAdd, onMove, hint, fitKey }: {
  points: BuilderPoint[]
  /** Changes when the view should show every point (a place searched, a route opened) — not on a click. */
  fitKey: number
  line: LatLon[] | null
  routing: boolean
  onAdd: (lat: number, lon: number) => void
  onMove: (index: number, lat: number, lon: number) => void
  hint: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import("leaflet").Map | null>(null)
  const tileRef = useRef<import("leaflet").TileLayer | null>(null)
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null)
  const fitted = useRef(-1)
  const tiles = useMapTiles()
  const tilesRef = useRef<LeafletTiles>(tiles)
  const props = useRef({ points, line, routing, onAdd, onMove, fitKey })
  props.current = { points, line, routing, onAdd, onMove, fitKey }

  const draw = (L: typeof import("leaflet")) => {
    const map = mapRef.current
    const group = layerRef.current
    if (!map || !group) return
    group.clearLayers()
    const { points, line, routing } = props.current
    if (line && line.length > 1) {
      L.polyline(line, { color: "#ffffff", weight: 9, opacity: 0.95, interactive: false }).addTo(group)
      L.polyline(line, { color: "#2563eb", weight: 5, opacity: routing ? 0.5 : 1, dashArray: routing ? "8 8" : undefined, interactive: false }).addTo(group)
    } else if (points.length > 1) {
      L.polyline(points.map((p) => [p.lat, p.lon] as LatLon), { color: "#64748b", weight: 3, dashArray: "6 8", interactive: false }).addTo(group)
    }
    points.forEach((p, i) => {
      const letter = String.fromCharCode(65 + (i % 26))
      const role = i === 0 ? "start" : i === points.length - 1 && points.length > 1 ? "end" : "via"
      const m = L.marker([p.lat, p.lon], {
        icon: L.divIcon({ className: "", iconSize: [0, 0], html: pin(letter, role) }), draggable: true, keyboard: false, riseOnHover: true,
      })
      if (p.label) m.bindTooltip(`${letter} · ${escapeHtml(p.label)}`, { direction: "top", offset: [0, -16] })
      m.on("dragend", () => { const ll = m.getLatLng(); props.current.onMove(i, ll.lat, ll.lng) })
      m.addTo(group)
    })
    // a place searched or a route opened: show every point; a click on the map never moves it (the next
    // point is often far: Douala, then Garoua)
    if (fitted.current !== props.current.fitKey) {
      fitted.current = props.current.fitKey
      const pts: LatLon[] = points.map((p) => [p.lat, p.lon] as LatLon)
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [56, 56], maxZoom: 12 })
      else if (pts.length === 1) map.setView(pts[0], Math.max(map.getZoom(), 9))
    }
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    let cancelled = false
    let observer: ResizeObserver | undefined
    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return
      const map = L.map(containerRef.current, { center: CAMEROON, zoom: 6, zoomControl: true })
      mapRef.current = map
      tileRef.current = makeTileLayer(L, tilesRef.current).addTo(map)
      layerRef.current = L.layerGroup().addTo(map)
      map.getContainer().style.cursor = "crosshair"
      map.on("click", (e: import("leaflet").LeafletMouseEvent) => props.current.onAdd(e.latlng.lat, e.latlng.lng))
      draw(L)
      observer = new ResizeObserver(() => { if (mapRef.current === map) map.invalidateSize() })
      observer.observe(containerRef.current)
    })
    return () => {
      cancelled = true
      observer?.disconnect()
      mapRef.current?.remove()
      mapRef.current = null
      tileRef.current = null
      layerRef.current = null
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
  }, [points, line, routing, fitKey])

  return (
    <>
      <link rel="stylesheet" href="/vendor/leaflet/leaflet.css" />
      <div ref={containerRef} className="relative z-0 h-full w-full" />
      <div className="pointer-events-none absolute left-1/2 top-3 z-[400] -translate-x-1/2 rounded-full bg-card/95 px-3 py-1 text-xs font-medium shadow">
        {hint}
      </div>
    </>
  )
}

function pin(letter: string, role: "start" | "end" | "via"): string {
  const bg = role === "start" ? "#059669" : role === "end" ? "#0f172a" : "#475569"
  const size = role === "via" ? 24 : 28
  return `<div style="width:${size}px;height:${size}px;margin:-${size / 2}px 0 0 -${size / 2}px;border-radius:50%;background:${bg};color:#fff;`
    + `border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);font:700 ${role === "via" ? 11 : 13}px/${size - 4}px system-ui;`
    + `text-align:center;cursor:grab">${letter}</div>`
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string))
}

function makeTileLayer(L: typeof import("leaflet"), tiles: LeafletTiles) {
  return L.tileLayer(tiles.url, {
    subdomains: tiles.subdomains.length ? tiles.subdomains : undefined,
    attribution: tiles.attribution,
    maxZoom: tiles.maxZoom,
  })
}
