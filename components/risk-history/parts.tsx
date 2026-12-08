"use client"

/**
 * Small building blocks of the Risk history & trends screen — the forms that replace the former rows
 * of bar charts: a two-choice switch, a share bar (one whole split into a few parts), a ranked list
 * (one thin bar per row, one hue) and the weekday × hour grid. Plain HTML: they need no chart library,
 * print their figures as text and stay readable in both themes.
 */
import { TYPE_COLORS, type ExceptionType } from "@/lib/exception-patterns-api"
import { useI18n } from "@/lib/i18n"
import { cn, textOn } from "@/lib/utils"

/**
 * Colour of an exception type on the page surface. Accidents are near-black in the shared palette,
 * which vanishes on the dark surface: there they take the text colour instead.
 */
export const typeColor = (type: string) =>
  type === "ACCIDENT" ? "var(--foreground)" : TYPE_COLORS[type as ExceptionType] ?? "#94a3b8"

export function TypeDot({ type, className }: { type: string; className?: string }) {
  return <span className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)} style={{ background: typeColor(type) }} />
}

/** Risk score 0–1 → its pill colours (same steps as the map). */
export function scoreStyle(s: number) {
  if (s >= 0.75) return "bg-red-600 text-white"
  if (s >= 0.5) return "bg-orange-500 text-white"
  if (s >= 0.25) return "bg-amber-400 text-amber-950"
  return "bg-emerald-500 text-white"
}

export function ScorePill({ score }: { score: number }) {
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums", scoreStyle(score))}>
      {Math.round(score * 100)} %
    </span>
  )
}

/** A choice between a few views of the same panel (map layer, breakdown): pressed = the one shown. */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-border bg-muted/60 p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cn("rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
            o.value === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export interface Part { key: string; label: string; value: number; color: string }

/**
 * One whole split into a few parts: a tall bar with each share printed on it where it fits, and the
 * parts listed under it with their figures (so nothing depends on the colour or on a tooltip).
 */
export function ShareBar({ parts, className }: { parts: Part[]; className?: string }) {
  const { locale } = useI18n()
  const shown = parts.filter((p) => p.value > 0)
  const total = shown.reduce((a, p) => a + p.value, 0)
  if (!total) return null
  const pct = (n: number) => (n / total) * 100
  const fmt = (n: number) => `${pct(n) >= 10 ? Math.round(pct(n)) : Math.round(pct(n) * 10) / 10} %`
  return (
    <div className={className}>
      <div className="flex h-8 w-full gap-0.5" role="img" aria-label={shown.map((p) => `${p.label} ${fmt(p.value)}`).join(", ")}>
        {shown.map((p, i) => (
          <div key={p.key} title={`${p.label} · ${p.value.toLocaleString(locale)} (${fmt(p.value)})`}
            className={cn("flex min-w-1 items-center justify-center text-xs font-semibold",
              i === 0 && "rounded-l-md", i === shown.length - 1 && "rounded-r-md")}
            style={{ width: `${pct(p.value)}%`, background: p.color, color: textOn(p.color) }}>
            {pct(p.value) >= 12 && fmt(p.value)}
          </div>
        ))}
      </div>
      <ul className="mt-3 space-y-1.5">
        {shown.map((p) => (
          <li key={p.key} className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span className="flex-1 truncate text-foreground">{p.label}</span>
            <span className="font-medium tabular-nums text-foreground">{p.value.toLocaleString(locale)}</span>
            <span className="w-14 text-right text-xs tabular-nums text-muted-foreground">{fmt(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The thin version, for a table row: the split only — the figures are in the row. */
export function MiniShare({ parts, label }: { parts: Part[]; label: string }) {
  const shown = parts.filter((p) => p.value > 0)
  const total = shown.reduce((a, p) => a + p.value, 0)
  if (!total) return <span className="text-muted-foreground">—</span>
  return (
    <span className="flex h-2 w-full min-w-16 gap-px overflow-hidden rounded-full" role="img"
      aria-label={`${label}: ${shown.map((p) => `${p.label} ${Math.round((p.value / total) * 100)} %`).join(", ")}`}
      title={shown.map((p) => `${p.label} ${p.value}`).join(" · ")}>
      {shown.map((p) => <span key={p.key} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
    </span>
  )
}

/**
 * Ranked rows — a name, one thin bar and its figure — all bars on the same baseline and in one hue:
 * the length is the only thing compared. `ordered` keeps the given order (bands), else largest first.
 */
export function RankBars({ rows, ordered = false, max = 8, className }: {
  rows: { key: string; label: string; value: number }[]
  ordered?: boolean
  max?: number
  className?: string
}) {
  const { locale } = useI18n()
  const list = (ordered ? rows : [...rows].sort((a, b) => b.value - a.value)).slice(0, max)
  const total = rows.reduce((a, r) => a + r.value, 0)
  const top = Math.max(1, ...list.map((r) => r.value))
  return (
    <ul className={cn("space-y-2.5", className)}>
      {list.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(5rem,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-foreground" title={r.label}>{r.label}</span>
          <span className="h-2 rounded-r-full bg-primary" style={{ width: `${Math.max(r.value ? 1.5 : 0, (r.value / top) * 100)}%` }} />
          <span className="whitespace-nowrap text-right tabular-nums">
            <span className="font-medium text-foreground">{r.value.toLocaleString(locale)}</span>
            <span className="ml-2 inline-block w-10 text-xs text-muted-foreground">{total ? `${Math.round((r.value / total) * 100)} %` : ""}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * When the exceptions happen: 7 days × 24 hours, the darker the more (one hue). The busiest slot is
 * also written above the grid, and each cell names its slot and count on hover / focus.
 */
export function WeekGrid({ grid }: { grid: number[][] }) {
  const { t, locale } = useI18n()
  let max = 0, peak: [number, number] = [0, 0]
  grid.forEach((row, d) => row.forEach((n, h) => { if (n > max) { max = n; peak = [d, h] } }))
  if (!max) return null
  // 5 steps: an empty slot stays on the surface, the others take 18 % → 100 % of the hue
  const step = (n: number) => (n === 0 ? 0 : 1 + Math.min(3, Math.floor((n / max) * 4)))
  const shade = (s: number) => (s === 0 ? "var(--muted)" : `color-mix(in oklab, var(--primary) ${[0, 22, 45, 70, 100][s]}%, var(--card))`)
  const slot = (d: number, h: number, n: number) =>
    t("rh.when.cell", { day: t(`rh.day.${d}`), from: h, to: (h + 1) % 24, n: n.toLocaleString(locale) })
  return (
    <div>
      <p className="text-sm text-foreground">
        {t("rh.when.peak", { day: t(`rh.day.${peak[0]}`), from: peak[1], to: (peak[1] + 1) % 24, n: max.toLocaleString(locale) })}
      </p>
      <div className="mt-3 grid grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-0.5" role="img" aria-label={t("rh.when.aria")}>
        {grid.map((row, d) => (
          <div key={d} className="contents">
            <span className="self-center text-xs text-muted-foreground">{t(`xp.weekday.${d}`)}</span>
            {row.map((n, h) => (
              <span key={h} title={slot(d, h, n)}
                className={cn("h-6 rounded-[3px]", d === peak[0] && h === peak[1] && "ring-2 ring-foreground ring-offset-1 ring-offset-card")}
                style={{ background: shade(step(n)) }} />
            ))}
          </div>
        ))}
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="pt-1 text-center text-[10px] leading-none tabular-nums text-muted-foreground">{h % 3 === 0 ? `${h}h` : ""}</span>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>{t("xp.trends.localTime")}</span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          {t("rh.when.less")}
          {[0, 1, 2, 3, 4].map((s) => <span key={s} className="h-3 w-3 rounded-[3px]" style={{ background: shade(s) }} />)}
          {t("rh.when.more")}
        </span>
      </div>
    </div>
  )
}

/** Colour swatches of a map legend. */
export function Swatches({ label, items }: { label: string; items: [string, string][] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-medium text-foreground">{label}</span>
      {items.map(([c, l]) => (
        <span key={l} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-sm" style={{ background: c }} />{l}
        </span>
      ))}
    </span>
  )
}
