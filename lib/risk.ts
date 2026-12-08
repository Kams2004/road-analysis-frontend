/**
 * The risk scale — the console's one strong colour system (tokens --risk-1 … --risk-4 and
 * --risk-none in app/globals.css). Level 1 low, 2 medium, 3 high, 4 very high; a score 0–1 maps
 * to a level with the ARR grid (< 25 %, < 50 %, < 75 %, ≥ 75 %). "No data" is grey, never green.
 *
 * Tailwind classes for elements (chips, badges, rows), and resolved colour strings for canvases
 * (Leaflet paths and markers, Recharts) where CSS variables cannot be used as attributes.
 */
export type RiskLevel = 1 | 2 | 3 | 4

export function levelOf(score: number | null | undefined): RiskLevel | null {
  if (score == null || Number.isNaN(score)) return null
  return score >= 0.75 ? 4 : score >= 0.5 ? 3 : score >= 0.25 ? 2 : 1
}

/** Solid chip / marker: fill + its text colour (AA). */
export const RISK_FILL: Record<RiskLevel, string> = {
  1: "bg-risk-1 text-risk-1-fg",
  2: "bg-risk-2 text-risk-2-fg",
  3: "bg-risk-3 text-risk-3-fg",
  4: "bg-risk-4 text-risk-4-fg",
}
/** Quiet badge / row tint: soft background + risk text (AA). */
export const RISK_SOFT: Record<RiskLevel, string> = {
  1: "bg-risk-1-soft text-risk-1-text",
  2: "bg-risk-2-soft text-risk-2-text",
  3: "bg-risk-3-soft text-risk-3-text",
  4: "bg-risk-4-soft text-risk-4-text",
}
/** Risk word / number on a neutral surface. */
export const RISK_TEXT: Record<RiskLevel, string> = {
  1: "text-risk-1-text",
  2: "text-risk-2-text",
  3: "text-risk-3-text",
  4: "text-risk-4-text",
}
export const RISK_NONE = "bg-muted text-muted-foreground"

// Same values as the light tokens, for server rendering / no-DOM fallbacks.
const FALLBACK: Record<string, string> = {
  "--risk-1": "#1f8450", "--risk-2": "#d49a2a", "--risk-3": "#c4530f", "--risk-4": "#c2181d",
  "--risk-none": "#8b939c",
  "--risk-1-text": "#106c3e", "--risk-2-text": "#8d5406", "--risk-3-text": "#a53e00", "--risk-4-text": "#b00c15",
}

/** A token's current colour (follows light / dark theme), e.g. cssColor("--risk-3"). */
export function cssColor(token: string): string {
  if (typeof window === "undefined") return FALLBACK[token] ?? "#64748b"
  const v = getComputedStyle(document.documentElement).getPropertyValue(token).trim()
  return v || FALLBACK[token] || "#64748b"
}

/** Fill colour of a level (null = no data), for Leaflet / charts. */
export function riskColor(level: RiskLevel | null): string {
  return cssColor(level ? `--risk-${level}` : "--risk-none")
}

/** Fill colour of a 0–1 score. */
export function riskColorOfScore(score: number | null | undefined): string {
  return riskColor(levelOf(score))
}
