"use client"

import { useEffect, useRef } from "react"
import { useMapTiles, type LeafletTiles } from "@/hooks/use-map-tiles"
import { baseTileLayer } from "@/lib/map-layers"
import { useT } from "@/lib/i18n"

export interface LatLng {
  lat: number
  lng: number
}

interface NavigationMapProps {
  userLocation: LatLng | null
  destination: LatLng | null
  routePoints?: LatLng[]
  /** Google map: stretches of `routePoints` where the traffic is slow or stopped ([from, to, level]). */
  traffic?: [number, number, "slow" | "jam"][]
  onMapReady?: () => void
}

/** Slow traffic, stopped traffic: the colours Google draws them with. */
const TRAFFIC_COLOR = { slow: "#F59E0B", jam: "#B91C1C" } as const

export default function NavigationMap({
  userLocation,
  destination,
  routePoints,
  traffic,
  onMapReady,
}: NavigationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import("leaflet").Map | null>(null)
  const startMarkerRef = useRef<import("leaflet").Marker | null>(null)
  const destMarkerRef = useRef<import("leaflet").Marker | null>(null)
  const routeLayerRef = useRef<import("leaflet").LayerGroup | null>(null)
  // the route is framed once per destination, not each time its traffic is read again
  const framedRef = useRef<string | null>(null)
  const userCircleRef = useRef<import("leaflet").CircleMarker | null>(null)
  const tileLayerRef = useRef<import("leaflet").TileLayer | null>(null)
  const t = useT()
  // Per-user base map (admin-controlled OSM URL or Google tiles).
  const tiles = useMapTiles()
  const tilesRef = useRef<LeafletTiles>(tiles)

  // ---------- Swap the base layer when the tile config arrives/changes ----------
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

  // ---------- Init map once ----------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    let cancelled = false

    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return
      // Suppress default icon URL resolution by webpack
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (L.Icon.Default.prototype as any)._getIconUrl

      const center: [number, number] = userLocation
        ? [userLocation.lat, userLocation.lng]
        : [4.0511, 9.7679] // Douala default

      const map = L.map(containerRef.current!, {
        center,
        zoom: 14,
        zoomControl: false,
        attributionControl: false,
      })
      mapRef.current = map

      // Base layer from the user's map preference (useMapTiles)
      tileLayerRef.current = makeTileLayer(L, tilesRef.current).addTo(map)

      L.control.attribution({ position: "bottomright", prefix: "" }).addTo(map)
      L.control.zoom({ position: "topright" }).addTo(map)

      onMapReady?.()
    })

    return () => {
      cancelled = true
      mapRef.current?.remove()
      mapRef.current = null
      startMarkerRef.current = null
      destMarkerRef.current = null
      routeLayerRef.current = null
      userCircleRef.current = null
      tileLayerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------- Update user location dot ----------
  useEffect(() => {
    if (!mapRef.current || !userLocation) return
    import("leaflet").then((L) => {
      const map = mapRef.current!

      if (userCircleRef.current) {
        userCircleRef.current.setLatLng([userLocation.lat, userLocation.lng])
      } else {
        // Blue pulsing dot (like the image)
        const pulse = L.divIcon({
          className: "",
          html: `
            <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
              <div style="
                position:absolute;
                width:28px;height:28px;
                border-radius:50%;
                background:rgba(59,130,246,0.2);
                animation:pulse-ring 1.8s ease-out infinite;
              "></div>
              <div style="
                width:12px;height:12px;
                border-radius:50%;
                background:#3b82f6;
                border:2.5px solid white;
                box-shadow:0 2px 6px rgba(0,0,0,0.3);
                position:relative;z-index:1;
              "></div>
            </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        })

        L.marker([userLocation.lat, userLocation.lng], { icon: pulse, zIndexOffset: 1000 })
          .addTo(map)
      }

      if (!destination) {
        map.setView([userLocation.lat, userLocation.lng], map.getZoom())
      }
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLocation])

  // ---------- Update destination marker + route ----------
  useEffect(() => {
    if (!mapRef.current) return
    import("leaflet").then((L) => {
      const map = mapRef.current!

      // Remove old destination marker
      if (destMarkerRef.current) {
        map.removeLayer(destMarkerRef.current)
        destMarkerRef.current = null
      }
      // Remove old route
      if (routeLayerRef.current) {
        map.removeLayer(routeLayerRef.current)
        routeLayerRef.current = null
      }

      if (!destination) return

      // Destination pin — red teardrop
      const destIcon = L.divIcon({
        className: "",
        html: `
          <div style="position:relative;width:32px;height:42px;">
            <svg viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg"
                 style="width:32px;height:42px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.35))">
              <path d="M16 0C7.163 0 0 7.163 0 16c0 10.627 14.072 24.627 15.29 25.805a1 1 0 001.42 0C17.928 40.627 32 26.627 32 16 32 7.163 24.837 0 16 0z"
                    fill="#ef4444"/>
              <circle cx="16" cy="16" r="7" fill="white"/>
            </svg>
          </div>`,
        iconSize: [32, 42],
        iconAnchor: [16, 42],
        popupAnchor: [0, -44],
      })

      const destMarker = L.marker([destination.lat, destination.lng], { icon: destIcon }).addTo(map)
      destMarkerRef.current = destMarker

      // Draw route polyline if we have points, else straight line
      const points: [number, number][] = routePoints && routePoints.length > 0
        ? routePoints.map((p) => [p.lat, p.lng])
        : userLocation
          ? [[userLocation.lat, userLocation.lng], [destination.lat, destination.lng]]
          : [[destination.lat, destination.lng]]

      if (points.length >= 2) {
        const line = { lineJoin: "round", lineCap: "round" } as const
        const group = L.layerGroup([
          L.polyline(points, { ...line, color: "#ffffff", weight: 8, opacity: 0.9 }),
          L.polyline(points, { ...line, color: "#3b82f6", weight: 5, opacity: 0.95 }),
        ])
        // slow and stopped stretches over the blue line, as on the Google map
        if (routePoints && routePoints.length > 0) {
          for (const [from, to, level] of traffic ?? []) {
            const part = points.slice(from, to + 1)
            if (part.length >= 2) group.addLayer(L.polyline(part, { ...line, color: TRAFFIC_COLOR[level], weight: 5, opacity: 1 }))
          }
        }
        routeLayerRef.current = group.addTo(map)
      }

      const frame = `${destination.lat},${destination.lng}`
      if (framedRef.current === frame && routePoints && routePoints.length > 0) return
      framedRef.current = routePoints && routePoints.length > 0 ? frame : null

      // Fit bounds to show both points
      const bounds: [number, number][] = userLocation
        ? [[userLocation.lat, userLocation.lng], [destination.lat, destination.lng]]
        : [[destination.lat, destination.lng]]

      if (bounds.length > 1) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [60, 60] })
      } else {
        map.setView([destination.lat, destination.lng], 14)
      }
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destination, routePoints, traffic])

  return (
    <>
      <style>{`
        @keyframes pulse-ring {
          0%   { transform: scale(0.5); opacity: 0.8; }
          80%  { transform: scale(2);   opacity: 0; }
          100% { transform: scale(2);   opacity: 0; }
        }
      `}</style>
      <link
        rel="stylesheet"
        href="/vendor/leaflet/leaflet.css"
      />
      <div className="relative w-full h-full">
        <div ref={containerRef} className="w-full h-full" />
        {(tiles.fallbackReason === "google_not_configured" || tiles.fallbackReason === "google_unavailable") && (
          <div className="pointer-events-none absolute bottom-2 left-2 z-[1000] rounded bg-background/85 px-2 py-0.5 text-[11px] text-muted-foreground shadow-sm">
            {t("pmap.common.googleFallback")}
          </div>
        )}
      </div>
    </>
  )
}

function makeTileLayer(L: typeof import("leaflet"), tiles: LeafletTiles) {
  return baseTileLayer(L, tiles)
}
