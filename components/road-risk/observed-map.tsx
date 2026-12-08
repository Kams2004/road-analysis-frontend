"use client"

/**
 * Map of one observed place (road analysis of the videos): the road it is on — the place itself
 * (start → end) drawn thick in magenta (a colour no road has on the map), the road before and after it thinner, so the
 * bend can be seen coming, at its middle and leaving; the start, the middle (apex), an arrow at the
 * end in the direction of travel; numbered markers where its pictures were taken (hover: a preview,
 * click: the zoom viewer); and the other places of the current list (click one to move to it).
 * Without a stored trace (places analysed before it was kept): the routed road, else the straight
 * start → middle → end line, dashed.
 * Loaded with next/dynamic (ssr: false) — Leaflet needs `window`.
 */
import { useEffect, useRef } from "react"
import { useMapTiles, type LeafletTiles } from "@/hooks/use-map-tiles"
import type { LatLon, ObservedPlace } from "@/lib/road-risk-api"
import { STATUS_COLOUR, TRACE_CASING, TRACE_COLOUR } from "./observed-shared"

export type MapPicture = { pos: LatLon; n: number; label: string; src: string | null }

export default function ObservedMap({ place, path, approximate, others, pictures, labels, onSelect, onPicture }: {
  place: ObservedPlace
  path: LatLon[] | null
  approximate: boolean
  others: ObservedPlace[]
  pictures: MapPicture[]
  labels: { start: string; middle: string; end: string; other: (p: ObservedPlace) => string }
  onSelect: (id: string) => void
  onPicture: (index: number) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import("leaflet").Map | null>(null)
  const tileRef = useRef<import("leaflet").TileLayer | null>(null)
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null)
  const fitted = useRef<string>("")
  const tiles = useMapTiles()
  const tilesRef = useRef<LeafletTiles>(tiles)
  const props = useRef({ place, path, approximate, others, pictures, labels, onSelect, onPicture })
  props.current = { place, path, approximate, others, pictures, labels, onSelect, onPicture }

  const draw = (L: typeof import("leaflet")) => {
    const map = mapRef.current
    const group = layerRef.current
    if (!map || !group) return
    group.clearLayers()
    const { place, path, approximate, others, pictures, labels, onSelect, onPicture } = props.current
    const colour = TRACE_COLOUR

    // other places first, so the selected one is drawn on top
    others.forEach((o) => {
      if (o.id === place.id) return
      L.circleMarker([o.lat, o.lon], {
        radius: 6, color: "#ffffff", weight: 2, fillColor: STATUS_COLOUR[o.status], fillOpacity: 0.9,
      })
        .bindTooltip(escapeHtml(labels.other(o)), { direction: "top" })
        .on("click", () => onSelect(o.id))
        .addTo(group)
    })

    const line: LatLon[] = path && path.length > 1 ? path : [place.start, [place.lat, place.lon], place.end]
    // the place itself (start → end) thick; the road before and after it thinner and lighter
    const i0 = nearestIndex(line, place.start)
    const i1 = Math.max(i0, nearestIndex(line, place.end))
    const before = line.slice(0, i0 + 1), main = line.slice(i0, i1 + 1), after = line.slice(i1)
    for (const part of [before, after]) {
      if (part.length < 2) continue
      L.polyline(part, { color: TRACE_CASING, weight: 7, opacity: 0.45, interactive: false }).addTo(group)
      L.polyline(part, { color: colour, weight: 4, opacity: 0.6, interactive: false, dashArray: approximate ? "6 6" : "2 7", lineCap: "round" }).addTo(group)
    }
    const body = main.length > 1 ? main : line
    L.polyline(body, { color: TRACE_CASING, weight: 11, opacity: 0.9, interactive: false }).addTo(group)
    L.polyline(body, {
      color: colour, weight: 7, opacity: 1, interactive: false, dashArray: approximate ? "8 8" : undefined,
    }).addTo(group)

    L.circleMarker(place.start, { radius: 7, color: TRACE_CASING, weight: 3, fillColor: "#ffffff", fillOpacity: 1 })
      .bindTooltip(escapeHtml(labels.start), { direction: "top" }).addTo(group)
    L.circleMarker([place.lat, place.lon], { radius: 6, color: "#ffffff", weight: 2, fillColor: TRACE_CASING, fillOpacity: 1 })
      .bindTooltip(escapeHtml(labels.middle), { direction: "top" }).addTo(group)
    const a = line[Math.max(0, line.length - 2)]
    const b = line[line.length - 1]
    L.marker(b, {
      icon: L.divIcon({ className: "", iconSize: [0, 0], html: arrow(bearing(a, b), colour) }),
      keyboard: false,
    }).bindTooltip(escapeHtml(labels.end), { direction: "top" }).addTo(group)

    // where each picture was taken: numbered, a preview on hover, the zoom viewer on click
    pictures.forEach((pic, i) => {
      const tip = `<div style="font:600 12px system-ui;margin-bottom:4px">${pic.n} · ${escapeHtml(pic.label)}</div>`
        + (pic.src ? `<img src="${escapeHtml(pic.src)}" alt="" style="display:block;width:176px;height:99px;object-fit:cover;border-radius:4px"/>` : "")
      L.marker(pic.pos, {
        icon: L.divIcon({ className: "", iconSize: [0, 0], html: pin(pic.n) }),
        title: pic.label,
        riseOnHover: true,
      }).bindTooltip(tip, { direction: "top", offset: [0, -22], opacity: 1 })
        .on("click", () => onPicture(i))
        .addTo(group)
    })

    const key = `${place.id}#${approximate}#${line.length}`
    if (fitted.current !== key) {
      fitted.current = key
      const all: LatLon[] = [...line, ...pictures.map((p) => p.pos)]
      map.fitBounds(L.latLngBounds(all), { padding: [56, 56], maxZoom: 18 })
    }
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    let cancelled = false
    let observer: ResizeObserver | undefined
    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return
      const map = L.map(containerRef.current, { zoomControl: true, center: props.current.place.start, zoom: 16 })
      mapRef.current = map
      tileRef.current = makeTileLayer(L, tilesRef.current).addTo(map)
      layerRef.current = L.layerGroup().addTo(map)
      draw(L)
      // the dialog animates open, phones rotate: measure again and refit whenever the box changes size
      observer = new ResizeObserver(() => {
        if (mapRef.current !== map) return
        map.invalidateSize()
        fitted.current = ""
        draw(L)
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
  }, [place, path, approximate, others, pictures])

  return (
    <>
      <link rel="stylesheet" href="/vendor/leaflet/leaflet.css" />
      <div ref={containerRef} className="relative z-0 h-full w-full" />
    </>
  )
}

function nearestIndex(line: LatLon[], p: LatLon): number {
  let best = 0, bd = Infinity
  line.forEach((q, i) => {
    const d = (q[0] - p[0]) ** 2 + ((q[1] - p[1]) * Math.cos((p[0] * Math.PI) / 180)) ** 2
    if (d < bd) { bd = d; best = i }
  })
  return best
}

/** A numbered picture pin (dark, as the road-book's black spots), its tip on the spot. */
function pin(n: number): string {
  return `<div style="position:relative;width:24px;height:30px;margin:-30px 0 0 -12px;cursor:pointer">`
    + `<svg viewBox="0 0 24 30" width="24" height="30" aria-hidden="true"><path d="M12 29 C12 29 2 17.5 2 11 a10 10 0 0 1 20 0 c0 6.5-10 18-10 18z" fill="#111827" stroke="#ffffff" stroke-width="2"/></svg>`
    + `<span style="position:absolute;top:4px;left:0;width:24px;text-align:center;font:700 11px/14px system-ui;color:#fff">${n}</span></div>`
}

/** Compass bearing a → b, degrees clockwise from north. */
function bearing(a: LatLon, b: LatLon): number {
  const r = Math.PI / 180
  const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r)
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r)
  return (Math.atan2(y, x) / r + 360) % 360
}

function arrow(deg: number, colour: string): string {
  return `<div style="width:26px;height:26px;margin:-13px 0 0 -13px;transform:rotate(${deg.toFixed(0)}deg)">`
    + `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">`
    + `<path d="M12 2 L20.5 20.5 L12 16 L3.5 20.5 Z" fill="${colour}" stroke="${TRACE_CASING}" stroke-width="2" stroke-linejoin="round"/>`
    + `</svg></div>`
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
