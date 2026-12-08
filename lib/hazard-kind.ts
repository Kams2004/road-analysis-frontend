/**
 * What a hazard / detection is shown as. A pothole detection accepted at validation as "degraded road"
 * (subtype degraded_road: cracked, crumbling or ravelled asphalt without a hole) is shown as its own kind —
 * own label, colour, icon and filter choice — although its type stays "pothole" (same detector).
 */
export const DEGRADED_ROAD = "degraded_road"

/** The kind shown: "degraded_road" for a degraded-road pothole, else the type. */
export function kindOf(type: string | null | undefined, subtype?: string | null): string {
  return type === "pothole" && subtype === DEGRADED_ROAD ? DEGRADED_ROAD : (type ?? "")
}

/** A kind chosen in a type filter → the API's type / subtype params ("pothole" = holes only). */
export function kindFilter(kind: string | null | undefined): { type?: string; subtype?: string } {
  if (!kind || kind === "all") return {}
  if (kind === DEGRADED_ROAD) return { type: "pothole", subtype: DEGRADED_ROAD }
  if (kind === "pothole") return { type: "pothole", subtype: "-" }        // "-": no separate subtype
  return { type: kind }
}

/** Whether a row with (type, subtype) matches a kind filter (client-side filters). */
export const kindMatches = (kind: string | null | undefined, type: string, subtype?: string | null) =>
  !kind || kind === "all" || kindOf(type, subtype) === kind

export const DEGRADED_ROAD_COLOR = "#92400e"           // brown / ochre: apart from the potholes' red

/** A type filter's choices: the types, "degraded road" right after "pothole". */
export const filterKinds = (types: readonly string[]): string[] =>
  types.flatMap((t) => (t === "pothole" ? [t, DEGRADED_ROAD] : [t]))

// ── Detectors not offered for the moment ─────────────────────────────────────
// Speed bumps: the detector is not used for now (2026-12-08). It is commented out of the model choice
// (components/model-selector.tsx), of BACKEND_MODELS (lib/module7-api.ts), of DETECTION_TYPES
// (lib/module6-api.ts) and of the settings menu (lib/settings-structure.ts); the lists built from the data
// (map filter and legend, settings tables, training data, model cards) leave them out through `offered`.
// To bring them back: empty the two lists below and uncomment those four places. Speed bumps already in
// the database keep their label, colour and rows; the "speed bump" road sign is another thing and stays.
export const UNUSED_TYPES: readonly string[] = ["speed_bump", "speed_hump"]     // detection types
export const UNUSED_MODELS: readonly string[] = ["speedbump"]                   // model / slot keys

/** False for a detection type or model key that is not offered for the moment. */
export const offered = (key: string): boolean => !UNUSED_TYPES.includes(key) && !UNUSED_MODELS.includes(key)
