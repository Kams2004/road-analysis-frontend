"use client"

/**
 * Map of a report before it is generated (POST /reports/preview): what the PDF will draw with the
 * filters of the form — the path (road section or driving route) with its start A and end B, the
 * cluster zone when one is chosen, and the items kept, in the colours of the PDF legend and numbered
 * like its table (numbers printed on the points up to 80 of them, as in the PDF; always in the tooltip).
 * Loaded with next/dynamic (ssr: false) — Leaflet needs `window`.
 */
import { useEffect, useRef } from "react"
import { useMapTiles, type LeafletTiles } from "@/hooks/use-map-tiles"

export type LatLon = [number, number]
export interface ReportPreview {
  report_type: string
  has_map: boolean
  items: number
  located: number
  shown: number
  path: { name: string; source: string; length_km: number; corridor_m: number; points: LatLon[] } | null
  zone: { name: string; geometry: GeoJSON.Geometry; corridor_m: number | null } | null
  points: { lat: number; lon: number; n: number; key: string; name: string }[]
  legend: { key: string; label: string; colour: string; count: number }[]
  summary: Record<string, unknown>
}

const PATH_CASING = "#93c5fd"       // the PDF's path: light-blue casing under a blue line
const PATH_COLOUR = "#1d4ed8"
const ZONE_COLOUR = "#2A2373"
const NUMBERED_UP_TO = 80           // as in the PDF

export default function ReportPreviewMap({ preview, labels }: {
  preview: ReportPreview
  labels: { start: string; end: string }
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import("leaflet").Map | null>(null)
  const tileRef = useRef<import("leaflet").TileLayer | null>(null)
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null)
  const tiles = useMapTiles()
  const tilesRef = useRef<LeafletTiles>(tiles)
  const props = useRef({ preview, labels })
  props.current = { preview, labels }

  const draw = (L: typeof import("leaflet")) => {
    const map = mapRef.current
    const group = layerRef.current
    if (!map || !group) return
    group.clearLayers()
    const { preview, labels } = props.current
    const bounds: LatLon[] = []

    if (preview.zone) {
      // the outline of the zone, for context: the map is framed on the path and the items, as in the PDF
      L.geoJSON(preview.zone.geometry as GeoJSON.GeoJsonObject, {
        interactive: false,
        style: { color: ZONE_COLOUR, weight: 2, dashArray: "6 5", fillColor: ZONE_COLOUR, fillOpacity: 0.05 },
      }).addTo(group)
    }

    const line = preview.path?.points ?? []
    if (line.length > 1) {
      L.polyline(line, { color: PATH_CASING, weight: 9, opacity: 0.9, interactive: false }).addTo(group)
      L.polyline(line, { color: PATH_COLOUR, weight: 3.5, opacity: 1, interactive: false }).addTo(group)
      bounds.push(...line)
    }

    const colour = new Map(preview.legend.map((l) => [l.key, l.colour]))
    const label = new Map(preview.legend.map((l) => [l.key, l.label]))
    const numbered = preview.points.length <= NUMBERED_UP_TO
    preview.points.forEach((p) => {
      const c = colour.get(p.key) ?? "#475569"
      const tip = `<div style="font:600 12px system-ui">${p.n} · ${escapeHtml(label.get(p.key) ?? p.key)}</div>`
        + (p.name ? `<div style="font:12px system-ui;max-width:240px;white-space:normal">${escapeHtml(p.name)}</div>` : "")
      const marker = numbered
        ? L.marker([p.lat, p.lon], {
            icon: L.divIcon({ className: "", iconSize: [0, 0], html: dot(p.n, c) }), keyboard: false, riseOnHover: true,
          })
        : L.circleMarker([p.lat, p.lon], { radius: 5, color: "#ffffff", weight: 1.5, fillColor: c, fillOpacity: 0.95 })
      marker.bindTooltip(tip, { direction: "top", offset: [0, numbered ? -10 : -4], opacity: 1 }).addTo(group)
      bounds.push([p.lat, p.lon])
    })

    // start and end on top of everything
    if (line.length > 1) {
      for (const [pos, letter, text] of [[line[0], "A", labels.start], [line[line.length - 1], "B", labels.end]] as const) {
        L.marker(pos, { icon: L.divIcon({ className: "", iconSize: [0, 0], html: end(letter) }), keyboard: false, zIndexOffset: 1000 })
          .bindTooltip(escapeHtml(text), { direction: "top", offset: [0, -12] })
          .addTo(group)
      }
    }

    if (bounds.length) map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 16 })
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    let cancelled = false
    let observer: ResizeObserver | undefined
    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return
      const map = L.map(containerRef.current, { zoomControl: true, center: [4.6, 11.2], zoom: 6, scrollWheelZoom: false })
      // the page scrolls past the map: the wheel zooms only once the map has been clicked
      map.on("click", () => map.scrollWheelZoom.enable())
      map.on("mouseout", () => map.scrollWheelZoom.disable())
      mapRef.current = map
      tileRef.current = makeTileLayer(L, tilesRef.current).addTo(map)
      layerRef.current = L.layerGroup().addTo(map)
      draw(L)
      let width = containerRef.current.clientWidth
      observer = new ResizeObserver(() => {
        if (mapRef.current !== map || !containerRef.current) return
        map.invalidateSize()
        if (Math.abs(containerRef.current.clientWidth - width) > 40) {      // the column changed size: frame again
          width = containerRef.current.clientWidth
          draw(L)
        }
      })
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
  }, [preview])

  return (
    <>
      <link rel="stylesheet" href="/vendor/leaflet/leaflet.css" />
      <div ref={containerRef} className="relative z-0 h-full w-full" />
    </>
  )
}

/** A numbered point, centred on its position. */
function dot(n: number, colour: string): string {
  return `<div style="width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:${colour};`
    + `border:1.5px solid #fff;box-shadow:0 1px 3px rgba(15,23,42,.35);color:#fff;font:700 10px/17px system-ui;`
    + `text-align:center;cursor:default">${n}</div>`
}

/** Start (A) / end (B) of the path, as on the PDF map. */
function end(letter: string): string {
  return `<div style="width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:#0f172a;`
    + `border:2px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,.45);color:#fff;font:700 12px/20px system-ui;`
    + `text-align:center">${letter}</div>`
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
