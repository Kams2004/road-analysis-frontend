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
