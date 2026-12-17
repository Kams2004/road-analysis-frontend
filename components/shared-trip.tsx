"use client"

/**
 * The page behind the link of a shared route (POST /trips/shared, made by the mobile app): the route on
 * the OpenStreetMap map, its length, duration and date. No account needed, nobody's name shown.
 */
import { useEffect, useRef, useState } from "react"
import { Clock, Loader2, MapPinOff, Route } from "lucide-react"
import { BrandLockup } from "@/components/brand"
import { LanguageSelect } from "@/components/language-select"
import { useI18n } from "@/lib/i18n"
import { decodePolyline } from "@/lib/polyline"

type Trip = { name: string; polyline: string; distance_m: number; duration_s: number; started_at: string; expires_at: string }

const ROUTE = "#2663E6"
const START = "#1E8A4C"
const END = "#E0182F"

function duration(s: number): string {
  const min = Math.max(1, Math.round(s / 60))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`
}

export function SharedTrip({ token }: { token: string }) {
  const { t, locale } = useI18n()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [failed, setFailed] = useState<"gone" | "network" | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetch(`/api/proxy/trips/shared/${encodeURIComponent(token)}`, { signal: ctrl.signal, cache: "no-store" })
      .then(async (r) => {
        if (r.ok) setTrip(await r.json())
        else setFailed(r.status === 404 ? "gone" : "network")
      })
      .catch((e) => { if (e.name !== "AbortError") setFailed("network") })
    return () => ctrl.abort()
  }, [token])

  useEffect(() => {
    if (!trip || !box.current) return
    let map: import("leaflet").Map | null = null
    let alive = true
    import("leaflet").then(({ default: L }) => {
      if (!alive || !box.current) return
      const path = decodePolyline(trip.polyline)
      map = L.map(box.current, { zoomControl: true })
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap contributors", maxZoom: 19 }).addTo(map)
      L.polyline(path, { color: "#fff", weight: 9, opacity: 0.95 }).addTo(map)
      const line = L.polyline(path, { color: ROUTE, weight: 5 }).addTo(map)
      const end = (at: [number, number], color: string, label: string) =>
        L.circleMarker(at, { radius: 8, color: "#fff", weight: 3, fillColor: color, fillOpacity: 1 }).bindTooltip(label).addTo(map!)
      end(path[0], START, t("share.start"))
      end(path[path.length - 1], END, t("share.end"))
      map.fitBounds(line.getBounds(), { padding: [32, 32], maxZoom: 17 })
    })
    return () => { alive = false; map?.remove() }
  }, [trip, t])

  const date = trip ? new Date(trip.started_at).toLocaleString(locale, { dateStyle: "long", timeStyle: "short" }) : ""
  return (
    <div className="flex h-dvh flex-col bg-background">
      <link rel="stylesheet" href="/vendor/leaflet/leaflet.css" />
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <BrandLockup tagline={t("share.title")} />
        <LanguageSelect compact className="w-[120px] shrink-0" />
      </header>
      {trip ? (
        <>
          <div className="border-b border-border px-4 py-3">
            <h1 className="truncate text-lg font-bold text-foreground">{trip.name}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><Route className="size-4 text-primary" />{(trip.distance_m / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km</span>
              <span className="inline-flex items-center gap-1.5"><Clock className="size-4 text-primary" />{duration(trip.duration_s)}</span>
              <span>{date}</span>
            </p>
          </div>
          <div ref={box} className="z-0 min-h-0 flex-1" aria-label={t("share.map")} role="region" />
        </>
      ) : (
        <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          {failed ? (
            <>
              <MapPinOff className="size-10 text-muted-foreground" />
              <h1 className="text-lg font-bold text-foreground">{t(failed === "gone" ? "share.goneTitle" : "share.failedTitle")}</h1>
              <p className="max-w-sm text-sm text-muted-foreground">{t(failed === "gone" ? "share.goneText" : "share.failedText")}</p>
            </>
          ) : <Loader2 className="size-7 animate-spin text-primary" aria-label={t("share.loading")} />}
        </main>
      )}
    </div>
  )
}
