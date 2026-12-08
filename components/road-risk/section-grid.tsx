"use client"

/**
 * Scoring grid of one section (annex 3): every criterion of the data sheet, grouped by category,
 * with the automatic value (source, evidence, "to check"), the analyst's value and note. A change
 * is saved at once (PATCH) and the section / route scores come back recomputed.
 */
import { useMemo, useState } from "react"
import { AlertTriangle, Bot, RotateCcw, UserPen, X } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { resolveMinioUrl } from "@/lib/api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { type Catalogue, type CriterionStatus, type Section } from "@/lib/road-risk-api"
import { RISK_FILL, type RiskLevel } from "@/lib/risk"

const NONE = "__none__"

export const STATUS_STYLE: Record<CriterionStatus, string> = {
  auto: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  partial: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  v2: "bg-violet-500/10 text-violet-700 dark:text-violet-400",
  todo: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  survey: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
}

export function LevelBadge({ level, label, provisional, provisionalText }: {
  level: number | null; label?: string; provisional?: boolean; provisionalText?: string
}) {
  if (!level) return <span className="text-xs text-muted-foreground">—</span>
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded px-1.5 text-xs font-bold", RISK_FILL[level as RiskLevel])}>{level}</span>
      {label && <span className="text-sm font-medium">{label}</span>}
      {provisional && provisionalText && <span className="text-xs italic text-muted-foreground">({provisionalText})</span>}
    </span>
  )
}

export function SectionGrid({ section, catalogue, canEdit, saving, onChange, onClose, title }: {
  section: Section
  /** Heading instead of "Section n" (an analyst's segment shown with the same grid). */
  title?: string
  catalogue: Catalogue
  canEdit: boolean
  saving: boolean
  onChange: (criterion: string, v: { value?: string | null; note?: string | null } | null) => void
  onClose: () => void
}) {
  const { t } = useI18n()
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const byCat = useMemo(() => {
    const m = new Map<string, typeof catalogue.criteria>()
    catalogue.criteria.forEach((c) => m.set(c.category, [...(m.get(c.category) ?? []), c]))
    return m
  }, [catalogue])
  const pct = `${(section.pct * 100).toFixed(1)} %`

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">
            {title ?? t("arr.grid.title", { n: section.index, from: section.from_km.toFixed(1), to: section.to_km.toFixed(1) })}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {section.max ? t("arr.grid.score", { total: section.total, max: section.max, pct }) : "—"}
            {" · "}
            {t("arr.grid.filled", { n: section.grid_filled, total: section.grid_total })}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <LevelBadge level={section.level} label={section.level ? catalogue.levels[String(section.level)] : undefined}
                      provisional={section.provisional} provisionalText={t("arr.provisional")} />
          <div className="flex items-center gap-2">
            <Switch id="only-missing" checked={onlyMissing} onCheckedChange={setOnlyMissing} />
            <Label htmlFor="only-missing" className="text-xs">{t("arr.grid.onlyMissing")}</Label>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t("arr.grid.close")}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {section.photo && (
        <div className="border-b border-border px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={resolveMinioUrl(section.photo.image_url) ?? ""} alt="" className="max-h-56 rounded object-contain" loading="lazy" />
          <p className="mt-1 text-xs text-muted-foreground">{t("arr.grid.photo", { km: section.photo.km.toFixed(1) })}</p>
        </div>
      )}
      {/* columns follow the grid's own width (container queries): it is shown full width for a section
          and in a narrower panel for a segment */}
      <div className="@container divide-y divide-border">
        {catalogue.categories.map((cat) => {
          const rows = (byCat.get(cat.key) ?? []).filter((c) => !onlyMissing || !section.values[c.key]?.value)
          if (!rows.length) return null
          return (
            <div key={cat.key} className="px-4 py-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{cat.label}</h4>
              <div className="space-y-2">
                {rows.map((c) => {
                  const v = section.values[c.key]
                  const autoLabel = v?.auto ? c.options.find((o) => o.code === v.auto)?.label : null
                  const score = v?.value ? c.options.find((o) => o.code === v.value)?.score : null
                  return (
                    <div key={c.key} className="grid gap-2 @xl:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] @xl:items-start @4xl:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,14rem)]">
                      <div className="min-w-0 pt-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm">{c.label}</span>
                          {c.in_annex3 && <span className="rounded bg-primary/10 px-1 text-[11px] font-medium text-primary">{t("arr.cov.grid")}</span>}
                        </div>
                        <span className={cn("mt-0.5 inline-block rounded px-1.5 text-[11px] font-medium", STATUS_STYLE[c.status])}>
                          {t(`arr.status.${c.status}`)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                          <Select
                            value={v?.value ?? NONE}
                            disabled={!canEdit || saving}
                            onValueChange={(val) => onChange(c.key, { value: val === NONE ? null : val, note: v?.note ?? null })}
                          >
                            <SelectTrigger className={cn("h-8 w-full min-w-0 flex-1 text-sm [&>span]:truncate", v?.overridden && "border-primary/60")}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE}>{t("arr.grid.notFilled")}</SelectItem>
                              {c.options.map((o) => (
                                <SelectItem key={o.code} value={o.code}>{o.label} ({o.score}/{c.max})</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                            {score != null ? `${score}/${c.max}` : ""}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                          {v?.overridden ? (
                            <>
                              <span className="inline-flex items-center gap-1 font-medium text-primary"><UserPen className="h-3 w-3" />{t("arr.grid.analyst")}</span>
                              <span>· {autoLabel ? t("arr.grid.auto", { value: autoLabel }) : t("arr.grid.noAuto")}</span>
                              {canEdit && (
                                <button type="button" className="inline-flex items-center gap-1 text-primary hover:underline"
                                        disabled={saving} onClick={() => onChange(c.key, null)}>
                                  <RotateCcw className="h-3 w-3" />{t("arr.grid.reset")}
                                </button>
                              )}
                            </>
                          ) : v?.auto ? (
                            <span className="inline-flex items-center gap-1"><Bot className="h-3 w-3" />{v.evidence || c.source}</span>
                          ) : (
                            <span>{c.source || t("arr.grid.noAuto")}</span>
                          )}
                          {v?.check && !v.overridden && (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-3 w-3" />{t("arr.grid.check")}
                            </span>
                          )}
                        </div>
                      </div>
                      {!canEdit ? (
                        v?.note ? <p className="min-w-0 pt-1.5 text-xs italic text-muted-foreground @xl:col-start-2 @4xl:col-start-auto">{v.note}</p> : null
                      ) : <Input
                        className="h-8 min-w-0 text-sm @xl:col-start-2 @4xl:col-start-auto"
                        placeholder={t("arr.grid.note")}
                        disabled={!canEdit || saving}
                        value={notes[c.key] ?? v?.note ?? ""}
                        onChange={(e) => setNotes((n) => ({ ...n, [c.key]: e.target.value }))}
                        onBlur={() => {
                          const text = (notes[c.key] ?? "").trim()
                          if (notes[c.key] === undefined || text === (v?.note ?? "")) return
                          // a note alone keeps the automatic value (and its later updates)
                          onChange(c.key, v?.overridden ? { value: v.value, note: text || null } : { note: text || null })
                        }}
                      />}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
