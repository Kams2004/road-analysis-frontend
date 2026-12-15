"use client"

/**
 * Base-map tiles for the signed-in user (GET /map-config): OpenStreetMap by
 * default, Google Maps when the user's preference (or the platform default)
 * says so and an administrator has configured a key. Fetched once and shared by
 * every map component; asked again after 10 minutes, or when the account or its preference changes.
 *
 *   const tiles = useMapTiles()
 *   L.tileLayer(tiles.url, { subdomains: tiles.subdomains, attribution: tiles.attribution, maxZoom: tiles.maxZoom })
 */
import { useEffect, useState } from "react"
import { getMapConfig, type MapConfig } from "@/lib/auth-api"

export interface LeafletTiles {
  provider: "osm" | "google"
  url: string
  subdomains: string[]
  attribution: string
  maxZoom: number
  /** Set when Google was requested but OSM is shown instead. */
  fallbackReason: string | null
  loaded: boolean
  /** Google map: transparent live-traffic tiles (lib/map-layers.ts lays them over the base map). */
  trafficUrl: string | null
  /** Google map: satellite imagery with the road names. */
  satelliteUrl: string | null
  /** Google map: relief (shaded terrain with the roads). */
  terrainUrl: string | null
  /** Google map: the plan, when the platform's base map is the satellite or the relief one. */
  roadmapUrl: string | null
}

const OSM_FALLBACK: LeafletTiles = {
  provider: "osm",
  url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  subdomains: ["a", "b", "c"],
  attribution: "© OpenStreetMap contributors",
  maxZoom: 19,
  fallbackReason: null,
  loaded: false,
  trafficUrl: null,
  satelliteUrl: null,
  terrainUrl: null,
  roadmapUrl: null,
}

let cached: Promise<MapConfig> | null = null

/** Convert the backend's expanded URL list back into a Leaflet template. */
export function toLeaflet(cfg: MapConfig): LeafletTiles {
  const urls = cfg.tile_urls
  let url = urls[0] ?? OSM_FALLBACK.url
  let subdomains: string[] = []
  if (urls.length > 1) {
    // e.g. https://a.tile…, https://b.tile… → https://{s}.tile… with [a, b]
    const first = urls[0]
    const m = first.match(/^(https?:\/\/)([^.]+)\.(.*)$/)
    if (m && urls.every((u) => u.startsWith(m[1]) && u.endsWith(`.${m[3]}`))) {
      url = `${m[1]}{s}.${m[3]}`
      subdomains = urls.map((u) => u.slice(m[1].length).split(".")[0])
    }
  }
  return {
    provider: cfg.provider,
    url,
    subdomains,
    attribution: cfg.attribution,
    maxZoom: cfg.max_zoom,
    fallbackReason: cfg.fallback_reason,
    loaded: true,
    trafficUrl: cfg.traffic_tile_urls?.[0] ?? null,
    satelliteUrl: cfg.satellite_tile_urls?.[0] ?? null,
    terrainUrl: cfg.terrain_tile_urls?.[0] ?? null,
    roadmapUrl: cfg.roadmap_tile_urls?.[0] ?? null,
  }
}

/** How long an answer is kept: an administrator may give an account the Google map while it is signed
 *  in, and a Google outage at the first map must not leave the console on OpenStreetMap until a reload. */
const KEEP_MS = 10 * 60_000
const KEEP_FALLBACK_MS = 60_000
let keepUntil = 0
const mounted = new Set<() => void>()

function current(): Promise<MapConfig> {
  if (!cached || Date.now() > keepUntil) {
    keepUntil = Date.now() + KEEP_MS
    // the labels of the Google tiles are drawn in the console's language
    const asked = getMapConfig(document.documentElement.lang.slice(0, 2) || undefined)
    cached = asked
    asked.then(
      (cfg) => { if (cfg.fallback_reason && cached === asked) keepUntil = Date.now() + KEEP_FALLBACK_MS },
      () => { if (cached === asked) cached = null },
    )
  }
  return cached
}

const same = (a: LeafletTiles, b: LeafletTiles) => JSON.stringify(a) === JSON.stringify(b)

export function useMapTiles(): LeafletTiles {
  const [tiles, setTiles] = useState<LeafletTiles>(OSM_FALLBACK)
  useEffect(() => {
    let alive = true
    const load = () => {
      current()
        .then((cfg) => { if (alive) setTiles((t) => { const n = toLeaflet(cfg); return same(t, n) ? t : n }) })
        .catch(() => { if (alive) setTiles((t) => (t.loaded ? t : { ...OSM_FALLBACK, loaded: true })) })
    }
    load()
    mounted.add(load)
    return () => { alive = false; mounted.delete(load) }
  }, [])
  return tiles
}

/** The account or its map preference changed: every map on the page asks again. */
export function invalidateMapTiles() {
  cached = null
  mounted.forEach((load) => load())
}
