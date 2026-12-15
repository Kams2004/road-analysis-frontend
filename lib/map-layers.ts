/**
 * Base layer shared by every Leaflet map of the console, with what the Google map adds.
 *
 *   baseTileLayer(L, tiles).addTo(map)
 *
 * On OpenStreetMap this is the plain tile layer. For an account on the Google map (Users → the
 * account → Map) the map also gets one button under the zoom that opens a small menu, the same as in
 * the mobile app: the type of map (Plan, Satellite, Relief — one at a time) and the live traffic (a
 * transparent layer between the base map and the data drawn on it, asked again every two minutes —
 * Google redraws it every minute). The choices are kept in the browser and apply at once to every map
 * on the page, and to every map opened later.
 */
import type { LeafletTiles } from "@/hooks/use-map-tiles"

type LNS = typeof import("leaflet")
type LMap = import("leaflet").Map
type LTile = import("leaflet").TileLayer

const KEY_TRAFFIC = "rr_map_traffic"
const KEY_VIEW = "rr_map_view"
const TRAFFIC_PANE = "rr-traffic"
const TRAFFIC_REFRESH_MS = 120_000

/** The types of map, in the order of the menu. */
const VIEWS = ["roadmap", "satellite", "terrain"] as const
type View = (typeof VIEWS)[number]
const viewUrl = (t: LeafletTiles, v: View | null): string | null =>
  v === "satellite" ? t.satelliteUrl : v === "terrain" ? t.terrainUrl : v === "roadmap" ? t.roadmapUrl : null

type Label = "menu" | "traffic" | View
const LABELS: Record<string, Record<Label, string>> = {
  fr: { menu: "Type de carte et trafic", traffic: "Trafic", roadmap: "Plan", satellite: "Satellite", terrain: "Relief" },
  en: { menu: "Map type and traffic", traffic: "Traffic", roadmap: "Map", satellite: "Satellite", terrain: "Relief" },
  es: { menu: "Tipo de mapa y tráfico", traffic: "Tráfico", roadmap: "Plano", satellite: "Satélite", terrain: "Relieve" },
}

const svg = (body: string) => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
  + `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${body}</svg>`
const ICONS: Record<Label | "check", string> = {
  menu: svg('<path d="m12 3 9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5"/>'),
  traffic: svg('<rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="17" r="1.4"/>'),
  roadmap: svg('<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5-6-2.5zM9 4v13.5M15 6.5V20"/>'),
  satellite: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  terrain: svg('<path d="m3 19 6-11 4 7 2.5-4L21 19z"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
}

const stored = (key: string): string => {
  try { return localStorage.getItem(key) ?? "" } catch { return "" }
}
const store = (key: string, value: string) => {
  try { localStorage.setItem(key, value) } catch { /* private mode */ }
}
/** The types this map offers. The plan is the base map itself unless the platform's base map is another type. */
const offered = (t: LeafletTiles): View[] => VIEWS.filter((v) => v === "roadmap" || viewUrl(t, v))
/** The type shown: the one chosen in this browser when this map has it, else the platform's base map. */
function shownView(t: LeafletTiles): { view: View; url: string } {
  const v = stored(KEY_VIEW) as View
  const url = VIEWS.includes(v) ? viewUrl(t, v) : null
  if (url) return { view: v, url }
  // the base map: the plan, unless the platform set the satellite or the relief one (the plan then has its own address)
  const base: View = !t.roadmapUrl ? "roadmap" : t.url === t.terrainUrl ? "terrain" : "satellite"
  return { view: v === "roadmap" ? "roadmap" : base, url: t.url }
}

interface Extras {
  /** Base layers on the map that came with Google extras (two for an instant while one replaces the other). */
  owners: Map<LTile, LeafletTiles>
  control: import("leaflet").Control
  traffic: LTile | null
  timer: number | null
  button: HTMLAnchorElement | null
  rows: Partial<Record<"traffic" | View, HTMLButtonElement>>
  close: () => void
}
/** The maps on the page that have the menu: a choice made on one is applied to all. */
const registry = new Map<LMap, Extras>()

function paint(row: HTMLButtonElement | undefined, on: boolean) {
  if (!row) return
  row.setAttribute("aria-checked", String(on))
  row.style.color = on ? "var(--primary, #2663E6)" : ""
  row.style.fontWeight = on ? "600" : "400"
  const tick = row.lastElementChild as HTMLElement | null
  if (tick) tick.style.visibility = on ? "visible" : "hidden"
}

function latest(x: Extras): LeafletTiles | null {
  let tiles: LeafletTiles | null = null
  x.owners.forEach((t) => { tiles = t })
  return tiles
}

function apply(L: LNS, map: LMap, x: Extras) {
  const tiles = latest(x)
  if (!tiles) return
  // another type: the base layers show its tiles instead of the platform's base map
  const { view } = shownView(tiles)
  x.owners.forEach((t, layer) => {
    const { url } = shownView(t)
    if ((layer as unknown as { _url: string })._url !== url) layer.setUrl(url)
  })
  for (const v of VIEWS) paint(x.rows[v], v === view)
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
      x.timer = window.setInterval(() => { if (document.visibilityState === "visible") x.traffic?.redraw() }, TRAFFIC_REFRESH_MS)
    } else if ((x.traffic as unknown as { _url: string })._url !== tiles.trafficUrl) {
      x.traffic.setUrl(tiles.trafficUrl)
    }
  } else if (x.traffic) {
    if (x.timer != null) window.clearInterval(x.timer)
    x.timer = null
    map.removeLayer(x.traffic)
    x.traffic = null
  }
  paint(x.rows.traffic, traffic)
  // the button itself says when something else than the plain plan is shown
  if (x.button) x.button.style.color = traffic || view !== "roadmap" ? "var(--primary, #2663E6)" : ""
}

function attach(L: LNS, map: LMap, layer: LTile, tiles: LeafletTiles) {
  let x = registry.get(map)
  if (!x) {
    const lang = (typeof document !== "undefined" && document.documentElement.lang.slice(0, 2)) || "fr"
    const labels = LABELS[lang] ?? LABELS.fr
    const made: Extras = { owners: new Map(), control: null as unknown as Extras["control"], traffic: null, timer: null, button: null, rows: {}, close: () => {} }
    const Control = L.Control.extend({
      onAdd() {
        const bar = L.DomUtil.create("div", "leaflet-bar")
        bar.style.position = "relative"
        const btn = L.DomUtil.create("a", "", bar) as HTMLAnchorElement
        btn.href = "#"
        btn.title = labels.menu
        btn.setAttribute("role", "button")
        btn.setAttribute("aria-label", labels.menu)
        btn.setAttribute("aria-haspopup", "menu")
        btn.setAttribute("aria-expanded", "false")
        btn.style.cssText = "display:flex;align-items:center;justify-content:center"
        btn.innerHTML = ICONS.menu
        made.button = btn
        const menu = L.DomUtil.create("div", "", bar)
        menu.setAttribute("role", "menu")
        menu.setAttribute("aria-label", labels.menu)
        menu.style.cssText = "display:none;position:absolute;left:calc(100% + 6px);top:-2px;min-width:148px;padding:4px;border-radius:8px;"
          + "background:var(--card, #fff);color:var(--foreground, #111827);border:1px solid var(--border, #d1d5db);"
          + "box-shadow:0 4px 14px rgba(0,0,0,.18);z-index:1000"
        const toggle = (open: boolean) => {
          menu.style.display = open ? "block" : "none"
          btn.setAttribute("aria-expanded", String(open))
        }
        made.close = () => toggle(false)
        const add = (what: "traffic" | View) => {
          const row = L.DomUtil.create("button", "", menu) as HTMLButtonElement
          row.type = "button"
          row.setAttribute("role", what === "traffic" ? "menuitemcheckbox" : "menuitemradio")
          row.style.cssText = "display:flex;width:100%;align-items:center;gap:8px;padding:6px 8px;border:0;border-radius:6px;"
            + "background:transparent;font:400 13px/18px inherit;font-family:inherit;text-align:left;cursor:pointer;white-space:nowrap"
          row.innerHTML = `${ICONS[what]}<span style="flex:1">${labels[what]}</span><span style="display:flex;visibility:hidden">${ICONS.check}</span>`
          L.DomEvent.on(row, "mouseenter", () => { row.style.background = "var(--muted, #f1f5f9)" })
          L.DomEvent.on(row, "mouseleave", () => { row.style.background = "transparent" })
          L.DomEvent.on(row, "click", (ev) => {
            L.DomEvent.stop(ev)
            if (what === "traffic") store(KEY_TRAFFIC, stored(KEY_TRAFFIC) === "1" ? "0" : "1")
            else { store(KEY_VIEW, what); toggle(false) }
            registry.forEach((other, m) => apply(L, m, other))
          })
          made.rows[what] = row
        }
        for (const v of offered(tiles)) add(v)
        if (tiles.trafficUrl) {
          const line = L.DomUtil.create("div", "", menu)
          line.style.cssText = "height:1px;margin:4px;background:var(--border, #e5e7eb)"
          add("traffic")
        }
        L.DomEvent.on(btn, "click", (ev) => { L.DomEvent.stop(ev); toggle(menu.style.display === "none") })
        L.DomEvent.on(bar, "keydown", (ev) => { if ((ev as KeyboardEvent).key === "Escape") { toggle(false); btn.focus() } })
        L.DomEvent.disableClickPropagation(bar)
        L.DomEvent.disableScrollPropagation(bar)
        return bar
      },
    })
    made.control = new Control({ position: "topleft" })
    x = made
    registry.set(map, x)
    x.control.addTo(map)
    map.on("click movestart", x.close)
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
    map.off("click movestart", x.close)
    if (x.traffic) map.removeLayer(x.traffic)
    map.removeControl(x.control)
  } catch { /* the map itself is being removed */ }
}

/** The base map of the signed-in account; `extras: false` for a map that must stay plain. */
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
