/**
 * Traffic-sign codes (two-stage sign pipeline): the built-in VIASafe sign
 * taxonomy (used when GET /models/signs/taxonomy is unavailable), the
 * localized sign names and `signLabel(code, lang)`, plus the UI strings of
 * the sign picker / per-class thresholds ("sign.*" keys).
 *
 * A detection of type "traffic_sign" carries a sign code as its subtype
 * (e.g. "speed_limit_50", "stop", "traffic_light", "unknown_sign"). Codes not
 * listed here are humanized ("no_entry" → "No entry", "speed_limit_70" →
 * "Speed limit 70 km/h").
 */

type L3 = "en" | "fr" | "es"

export interface SignFamily { code: string; name_en: string; name_fr: string }
export interface SignClass { code: string; name_en: string; name_fr: string; family: string }
export interface SignTaxonomy {
  taxonomy_version: string | null
  source: "file" | "card" | "builtin"
  families: SignFamily[]
  classes: SignClass[]
}

export const SIGN_FAMILIES: SignFamily[] = [
  { code: "priority", name_en: "Priority", name_fr: "Priorité" },
  { code: "prohibition", name_en: "Prohibition", name_fr: "Interdiction" },
  { code: "speed_limit", name_en: "Speed limits", name_fr: "Limitations de vitesse" },
  { code: "mandatory", name_en: "Mandatory", name_fr: "Obligation" },
  { code: "warning", name_en: "Warning", name_fr: "Danger" },
  { code: "information", name_en: "Information", name_fr: "Indication" },
  { code: "signals", name_en: "Traffic signals", name_fr: "Signaux lumineux" },
  { code: "other", name_en: "Other", name_fr: "Autre" },
]

// [code, family, English, French]
const RAW: [string, string, string, string][] = [
  ["stop", "priority", "Stop", "Stop"],
  ["give_way", "priority", "Give way", "Cédez le passage"],
  ["priority_road", "priority", "Priority road", "Route prioritaire"],
  ["end_priority_road", "priority", "End of priority road", "Fin de route prioritaire"],

  ["no_entry", "prohibition", "No entry", "Sens interdit"],
  ["no_vehicles", "prohibition", "No vehicles", "Circulation interdite"],
  ["no_overtaking", "prohibition", "No overtaking", "Interdiction de dépasser"],
  ["no_parking", "prohibition", "No parking", "Stationnement interdit"],
  ["no_stopping", "prohibition", "No stopping", "Arrêt et stationnement interdits"],
  ["no_left_turn", "prohibition", "No left turn", "Interdiction de tourner à gauche"],
  ["no_right_turn", "prohibition", "No right turn", "Interdiction de tourner à droite"],
  ["no_u_turn", "prohibition", "No U-turn", "Demi-tour interdit"],
  ["no_trucks", "prohibition", "No trucks", "Accès interdit aux poids lourds"],
  ["no_horn", "prohibition", "No horn", "Signaux sonores interdits"],
  ["end_prohibition", "prohibition", "End of all prohibitions", "Fin de toutes les interdictions"],

  ...[10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130].map(
    (n) => [`speed_limit_${n}`, "speed_limit", `Speed limit ${n} km/h`, `Limitation ${n} km/h`] as [string, string, string, string],
  ),
  ["end_speed_limit", "speed_limit", "End of speed limit", "Fin de limitation de vitesse"],

  ["keep_right", "mandatory", "Keep right", "Contournement par la droite"],
  ["keep_left", "mandatory", "Keep left", "Contournement par la gauche"],
  ["turn_right_ahead", "mandatory", "Turn right ahead", "Obligation de tourner à droite"],
  ["turn_left_ahead", "mandatory", "Turn left ahead", "Obligation de tourner à gauche"],
  ["ahead_only", "mandatory", "Ahead only", "Direction obligatoire tout droit"],
  ["roundabout_mandatory", "mandatory", "Roundabout", "Carrefour giratoire obligatoire"],

  ["general_danger", "warning", "General danger", "Autres dangers"],
  ["pedestrians", "warning", "Pedestrians", "Passage de piétons"],
  ["children", "warning", "Children", "Enfants"],
  ["curve_left", "warning", "Curve to the left", "Virage à gauche"],
  ["curve_right", "warning", "Curve to the right", "Virage à droite"],
  ["double_bend", "warning", "Double bend", "Succession de virages"],
  ["left_hairpin_curve", "warning", "Hairpin bend to the left", "Virage en épingle à gauche"],
  ["road_works", "warning", "Road works", "Travaux"],
  ["men_at_work", "warning", "Men at work", "Travaux (ouvriers)"],
  ["slippery_road", "warning", "Slippery road", "Chaussée glissante"],
  ["falling_rocks", "warning", "Falling rocks", "Chutes de pierres"],
  ["narrow_road", "warning", "Road narrows", "Chaussée rétrécie"],
  ["narrow_bridge", "warning", "Narrow bridge", "Pont étroit"],
  ["speed_bump", "warning", "Speed bump", "Ralentisseur"],
  ["uneven_road", "warning", "Uneven road", "Chaussée déformée"],
  ["crossroads", "warning", "Crossroads", "Intersection"],
  ["roundabout_ahead", "warning", "Roundabout ahead", "Carrefour giratoire"],
  ["traffic_signals_ahead", "warning", "Traffic signals ahead", "Feux tricolores"],
  ["animals", "warning", "Animals", "Passage d'animaux"],
  ["steep_descent", "warning", "Steep descent", "Descente dangereuse"],
  ["steep_ascent", "warning", "Steep ascent", "Montée à forte pente"],
  ["two_way_traffic", "warning", "Two-way traffic", "Circulation à double sens"],
  ["level_crossing", "warning", "Level crossing", "Passage à niveau"],

  ["pedestrian_crossing", "information", "Pedestrian crossing", "Passage pour piétons"],
  ["parking", "information", "Parking", "Parking"],
  ["one_way", "information", "One way", "Sens unique"],
  ["dead_end", "information", "Dead end", "Impasse"],
  ["hospital", "information", "Hospital", "Hôpital"],
  ["bus_stop", "information", "Bus stop", "Arrêt de bus"],

  ["traffic_light", "signals", "Traffic light", "Feu tricolore"],

  ["unknown_sign", "other", "Unknown sign", "Panneau non identifié"],
]

/** Built-in taxonomy (fallback for the Correct dialog). */
export const BUILTIN_SIGN_CLASSES: SignClass[] = RAW.map(([code, family, name_en, name_fr]) => ({ code, family, name_en, name_fr }))

export const BUILTIN_SIGN_TAXONOMY: SignTaxonomy = {
  taxonomy_version: null,
  source: "builtin",
  families: SIGN_FAMILIES,
  classes: BUILTIN_SIGN_CLASSES,
}

// Generic subtypes of the old console / legacy model: labels only (not offered in the picker).
const LEGACY: Record<string, [string, string]> = {
  speed_limit: ["Speed limit", "Limitation de vitesse"],
  yield: ["Give way", "Cédez le passage"],
  warning: ["Warning sign", "Panneau de danger"],
  direction: ["Direction sign", "Panneau de direction"],
  other: ["Other sign", "Autre panneau"],
  not_a_sign: ["Not a sign", "Pas un panneau"],
}

const NAMES = new Map<string, [string, string]>([
  ...Object.entries(LEGACY),
  ...RAW.map(([code, , en, fr]) => [code, [en, fr]] as [string, [string, string]]),
])

/** Merge the names served by GET /models/signs/taxonomy (they win over the built-in ones). */
export function registerSignNames(classes: SignClass[]) {
  for (const c of classes) if (c.code && (c.name_en || c.name_fr)) NAMES.set(c.code, [c.name_en || c.name_fr, c.name_fr || c.name_en])
}

/** "speed_limit_50" → "Speed limit 50 km/h"; "no_entry" → "No entry". */
export function humanizeSign(code: string, lang: L3 | string = "en"): string {
  const m = /^speed_limit_(\d+)$/.exec(code)
  if (m) return lang === "fr" ? `Limitation ${m[1]} km/h` : lang === "es" ? `Límite ${m[1]} km/h` : `Speed limit ${m[1]} km/h`
  const s = code.replace(/_/g, " ").trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : code
}

/** Localized name of a sign code (French, else English), humanized when unknown. */
export function signLabel(code: string | null | undefined, lang: L3 | string = "en"): string {
  if (!code) return ""
  const n = NAMES.get(code)
  if (n) return lang === "fr" ? n[1] : n[0]
  return humanizeSign(code, lang)
}

/** Localized name of a sign family. */
export function signFamilyLabel(f: Pick<SignFamily, "code" | "name_en" | "name_fr"> | undefined, code: string, lang: L3 | string = "en"): string {
  if (f) return (lang === "fr" ? f.name_fr : f.name_en) || f.name_en || code
  return humanizeSign(code, lang)
}

/** Parked-vehicle subtypes (Module 5) — mirrors pv.subtype.* in parked-vehicle.ts. */
const PARKED_VEHICLE_SUBTYPES: Record<L3, Record<string, string>> = {
  en: { blocking: "Blocking the lane", wrong_side: "Wrong side", roadside: "Roadside" },
  fr: { blocking: "Bloque la voie", wrong_side: "Mauvais côté", roadside: "Bord de route" },
  es: { blocking: "Bloquea el carril", wrong_side: "Lado contrario", roadside: "Borde de la vía" },
}

/** Display text of a detection/hazard subtype: sign name for traffic signs, localized parked-vehicle subtypes, else the raw code with spaces. */
export function subtypeText(type: string | null | undefined, sub: string | null | undefined, lang: L3 | string = "en"): string {
  if (!sub) return ""
  if (type === "traffic_sign") return signLabel(sub, lang)
  if (type === "parked_vehicle") {
    const l: L3 = lang === "fr" || lang === "es" ? lang : "en"
    return PARKED_VEHICLE_SUBTYPES[l][sub] ?? sub.replace(/_/g, " ")
  }
  return sub.replace(/_/g, " ")
}
