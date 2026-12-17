"use client"

/** The road sections with a registered speed limit, coloured by what our signs say; the chosen one with its signs. */
import { useEffect, useMemo, useRef, useState } from "react"
import { useMapTiles } from "@/hooks/use-map-tiles"
import { baseTileLayer } from "@/lib/map-layers"
import { decodePolyline } from "@/lib/polyline"
import type { SpeedSection } from "@/lib/speed-sections-api"
import { cn } from "@/lib/utils"

type L = typeof import("leaflet")

export type SectionTone = "same" | "different" | "none" | "off"
export const SECTION_COLORS: Record<SectionTone, string> = { same: "#1E8A4C", different: "#E0182F", none: "#2663E6", off: "#64748B" }
export const toneOf = (s: SpeedSection): SectionTone => (s.enabled ? s.status : "off")

/** A limit drawn as the road sign. */
const signHtml = (v: number) =>
  `<div style="width:26px;height:26px;border-radius:50%;background:#fff;border:4px solid #E0182F;display:flex;align-items:center;justify-content:center;font:700 ${v > 99 ? 9 : 11}px/1 Inter,sans-serif;color:#111;box-shadow:0 1px 4px rgba(0,0,0,.4)">${v}</div>`

export function SpeedSectionsMap({ sections, selectedId, onSelect, label, className }: {
  sections: SpeedSection[]
  selectedId: string | null
  onSelect: (id: string) => void
  label: string
  className?: string
}) {
  const tiles = useMapTiles()
  const box = useRef<HTMLDivElement>(null)
  const [env, setEnv] = useState<{ L: L; map: import("leaflet").Map; lines: import("leaflet").LayerGroup; chosen: import("leaflet").LayerGroup } | null>(null)
  const select = useRef(onSelect)
  useEffect(() => { select.current = onSelect }, [onSelect])
  const paths = useMemo(() => new Map(sections.map((s) => [s.id, decodePolyline(s.polyline)])), [sections])

  useEffect(() => {
    let map: import("leaflet").Map | null = null
    let alive = true
    import("leaflet").then((L) => {
      if (!alive || !box.current) return
      map = L.map(box.current, { center: [4.5, 11.5], zoom: 6, renderer: L.canvas({ tolerance: 8 }) })
      setEnv({ L, map, lines: L.layerGroup().addTo(map), chosen: L.layerGroup().addTo(map) })
    })
    return () => { alive = false; map?.remove(); setEnv(null) }
  }, [])

  useEffect(() => {
    if (!env) return
    const layer = baseTileLayer(env.L, tiles).addTo(env.map)
    layer.bringToBack()
    return () => { env.map.removeLayer(layer) }
  }, [env, tiles])

  useEffect(() => {
    if (!env) return
    env.lines.clearLayers()
    for (const s of sections) {
      const tone = toneOf(s)
      env.L.polyline(paths.get(s.id)!, { color: SECTION_COLORS[tone], weight: 5, opacity: 0.85, dashArray: tone === "off" ? "6 8" : undefined })
        .bindTooltip(() => { const el = document.createElement("span"); el.textContent = `${s.name} · ${s.limit_kmh} km/h`; return el }, { sticky: true })
        .on("click", () => select.current(s.id))
        .addTo(env.lines)
    }
  }, [env, sections, paths])

  // The chosen section over the others, with its signs; none chosen: the whole list in view.
  const chosen = selectedId ? sections.find((s) => s.id === selectedId) : undefined
  useEffect(() => {
    if (!env) return
    env.chosen.clearLayers()
    if (!chosen) return
    const path = paths.get(chosen.id)!
    env.L.polyline(path, { color: "#fff", weight: 12, opacity: 0.95, interactive: false }).addTo(env.chosen)
    env.L.polyline(path, { color: SECTION_COLORS[toneOf(chosen)], weight: 7, opacity: 1, interactive: false }).addTo(env.chosen)
    for (const g of chosen.signs) {
      env.L.marker([g.latitude, g.longitude], {
        icon: env.L.divIcon({ className: "", html: signHtml(g.limit_kmh), iconSize: [26, 26], iconAnchor: [13, 13] }), interactive: false, keyboard: false,
      }).addTo(env.chosen)
    }
  }, [env, chosen, paths])

  const fitted = useRef<{ map: unknown; key: string } | null>(null)
  useEffect(() => {
    if (!env || !sections.length) return
    const key = selectedId ?? "all"
    if (fitted.current?.map === env.map && fitted.current.key === key) return
    fitted.current = { map: env.map, key }
    const pts = chosen ? paths.get(chosen.id)! : [...paths.values()].flat()
    // Not animated: Leaflet drops a zoom asked while another one is still moving.
    env.map.fitBounds(env.L.latLngBounds(pts), { padding: [36, 36], maxZoom: 17, animate: false })
  }, [env, sections, selectedId, chosen, paths])

  return (
    <>
      <link rel="stylesheet" href="/vendor/leaflet/leaflet.css" />
      <div ref={box} role="region" aria-label={label} className={cn("relative isolate z-0 overflow-hidden rounded-xl border border-border", className)} />
    </>
  )
}
