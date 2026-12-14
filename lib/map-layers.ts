/**
 * Base layer shared by every Leaflet map of the console, with what the Google map adds.
 *
 *   baseTileLayer(L, tiles).addTo(map)
 *
 * On OpenStreetMap this is the plain tile layer. For an account on the Google map (Users → the
 * account → Map) the map also gets buttons under the zoom: live traffic (a transparent layer between
 * the base map and the data drawn on it, asked again every two minutes — Google redraws it every
 * minute) and the other views of the map — satellite, relief (and the plan when the platform's base
 * map is not the plan). One view at a time; the choices are kept in the browser and apply to every map.
 */
import type { LeafletTiles } from "@/hooks/use-map-tiles"

type LNS = typeof import("leaflet")
type LMap = import("leaflet").Map
type LTile = import("leaflet").TileLayer

const KEY_TRAFFIC = "rr_map_traffic"
const KEY_VIEW = "rr_map_view"
const TRAFFIC_PANE = "rr-traffic"
const TRAFFIC_REFRESH_MS = 120_000

/** The views offered beside the base map, in the order of their buttons. */
const VIEWS = ["roadmap", "satellite", "terrain"] as const
type View = (typeof VIEWS)[number]
const viewUrl = (t: LeafletTiles, v: View | null): string | null =>
  v === "satellite" ? t.satelliteUrl : v === "terrain" ? t.terrainUrl : v === "roadmap" ? t.roadmapUrl : null

const LABELS: Record<string, Record<"traffic" | View, string>> = {
  fr: { traffic: "Trafic en temps réel", roadmap: "Vue plan", satellite: "Vue satellite", terrain: "Vue relief" },
  en: { traffic: "Live traffic", roadmap: "Plan view", satellite: "Satellite view", terrain: "Relief view" },
  es: { traffic: "Tráfico en tiempo real", roadmap: "Vista de plano", satellite: "Vista de satélite", terrain: "Vista de relieve" },
}

const SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
const ICONS: Record<"traffic" | View, string> = {
  traffic: `${SVG}<rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="17" r="1.4"/></svg>`,
  roadmap: `${SVG}<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5-6-2.5zM9 4v13.5M15 6.5V20"/></svg>`,
  satellite: `${SVG}<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`,
  terrain: `${SVG}<path d="m3 19 6-11 4 7 2.5-4L21 19z"/></svg>`,
}

const stored = (key: string): string => {
  try { return localStorage.getItem(key) ?? "" } catch { return "" }
}
const store = (key: string, value: string) => {
  try { localStorage.setItem(key, value) } catch { /* private mode */ }
}
/** The view chosen in this browser, when this map has it. */
function chosenView(t: LeafletTiles): View | null {
  const v = stored(KEY_VIEW) as View
  return VIEWS.includes(v) && viewUrl(t, v) ? v : null
}

interface Extras {
  /** Base layers on the map that came with Google extras (two for an instant while one replaces the other). */
  owners: Map<LTile, LeafletTiles>
  control: import("leaflet").Control
  traffic: LTile | null
  timer: number | null
  buttons: Partial<Record<"traffic" | View, HTMLAnchorElement>>
}
const registry = new WeakMap<LMap, Extras>()

function paint(btn: HTMLAnchorElement | undefined, on: boolean) {
  if (!btn) return
  btn.style.background = on ? "var(--primary, #2663E6)" : ""
  btn.style.color = on ? "var(--primary-foreground, #fff)" : ""
  btn.setAttribute("aria-pressed", String(on))
}

function latest(x: Extras): LeafletTiles | null {
  let tiles: LeafletTiles | null = null
  x.owners.forEach((t) => { tiles = t })
  return tiles
}

function apply(L: LNS, map: LMap, x: Extras) {
  const tiles = latest(x)
  if (!tiles) return
  // another view: the base layers show its tiles instead of the platform's base map
  const view = chosenView(tiles)
  x.owners.forEach((t, layer) => {
    const url = viewUrl(t, view) ?? t.url
    if ((layer as unknown as { _url: string })._url !== url) layer.setUrl(url)
  })
  for (const v of VIEWS) paint(x.buttons[v], v === view)
  // traffic: its own layer, above the base map and under everything drawn on it
  const traffic = stored(KEY_TRAFFIC) === "1" && !!tiles.trafficUrl
  if (traffic && tiles.trafficUrl) {
    if (!map.getPane(TRAFFIC_PANE)) {
      const pane = map.createPane(TRAFFIC_PANE)
      pane.style.zIndex = "250"
      pane.style.pointerEvents = "none"
    }
    if (!x.traffic) {
      x.traffic = L.tileLayer(tiles.trafficUrl, { pane: TRAFFIC_PANE, maxZoom: tiles.maxZoom }).addTo(map)
      x.timer = window.setInterval(() => x.traffic?.redraw(), TRAFFIC_REFRESH_MS)
    } else if ((x.traffic as unknown as { _url: string })._url !== tiles.trafficUrl) {
      x.traffic.setUrl(tiles.trafficUrl)
    }
  } else if (x.traffic) {
    if (x.timer != null) window.clearInterval(x.timer)
    x.timer = null
    map.removeLayer(x.traffic)
    x.traffic = null
  }
  paint(x.buttons.traffic, traffic)
}

function attach(L: LNS, map: LMap, layer: LTile, tiles: LeafletTiles) {
  let x = registry.get(map)
  if (!x) {
    const lang = (typeof document !== "undefined" && document.documentElement.lang.slice(0, 2)) || "fr"
    const labels = LABELS[lang] ?? LABELS.fr
    const buttons: Extras["buttons"] = {}
    const Control = L.Control.extend({
      onAdd() {
        const bar = L.DomUtil.create("div", "leaflet-bar")
        const add = (what: "traffic" | View) => {
          const a = L.DomUtil.create("a", "", bar) as HTMLAnchorElement
          a.href = "#"
          a.title = labels[what]
          a.setAttribute("role", "button")
          a.setAttribute("aria-label", labels[what])
          a.style.display = "flex"
          a.style.alignItems = "center"
          a.style.justifyContent = "center"
          a.innerHTML = ICONS[what]
          L.DomEvent.on(a, "click", (ev) => {
            L.DomEvent.stop(ev)
            if (what === "traffic") store(KEY_TRAFFIC, stored(KEY_TRAFFIC) === "1" ? "0" : "1")
            else store(KEY_VIEW, stored(KEY_VIEW) === what ? "" : what)     // a second click: back to the base map
            const cur = registry.get(map)
            if (cur) apply(L, map, cur)
          })
          buttons[what] = a
        }
        if (tiles.trafficUrl) add("traffic")
        for (const v of VIEWS) if (viewUrl(tiles, v)) add(v)
        L.DomEvent.disableClickPropagation(bar)
        return bar
      },
    })
    x = { owners: new Map(), control: new Control({ position: "topleft" }), traffic: null, timer: null, buttons }
    registry.set(map, x)
    x.control.addTo(map)
  }
  x.owners.set(layer, tiles)
  apply(L, map, x)
}

function detach(map: LMap, layer: LTile) {
  const x = registry.get(map)
  if (!x) return
  x.owners.delete(layer)
  if (x.owners.size > 0) return
  registry.delete(map)
  if (x.timer != null) window.clearInterval(x.timer)
  try {
    if (x.traffic) map.removeLayer(x.traffic)
    map.removeControl(x.control)
  } catch { /* the map itself is being removed */ }
}

/** The base map of the signed-in account; `extras: false` for a map that must stay plain (report previews). */
export function baseTileLayer(L: LNS, tiles: LeafletTiles, opts: { extras?: boolean } = {}): LTile {
  // `subdomains` only when there are some: an explicit `undefined` replaces Leaflet's default and the
  // layer then fails on its first tile ("reading 'length'") — the case of every single-address tile
  // set, Google's included.
  const layer = L.tileLayer(tiles.url, {
    attribution: tiles.attribution,
    maxZoom: tiles.maxZoom,
    ...(tiles.subdomains.length ? { subdomains: tiles.subdomains } : {}),
  })
  if (opts.extras !== false && (tiles.trafficUrl || VIEWS.some((v) => viewUrl(tiles, v)))) {
    let on: LMap | null = null
    layer.on("add", () => {
      on = (layer as unknown as { _map: LMap | null })._map
      if (on) attach(L, on, layer, tiles)
    })
    layer.on("remove", () => {
      if (on) detach(on, layer)
      on = null
    })
  }
  return layer
}
