"use client"

/**
 * The route's sections (tronçons), as a table that can be closed, shown 10 rows a page. While a
 * section's grid is open below it, the table shrinks to half its height (about 5 rows, scrolled to the
 * chosen one) so the grid is close at hand; it comes back to its full height when the grid is closed.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Maximize2, Minimize2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LevelBadge } from "@/components/road-risk/section-grid"
import { useI18n } from "@/lib/i18n"
import type { Section } from "@/lib/road-risk-api"
import { cn } from "@/lib/utils"

const PAGE = 10

export function SectionsTable({ sections, selected, onSelect, spotCount, badge, tools }: {
  sections: Section[]
  selected: number | null
  onSelect: (index: number) => void
  /** Black spots shown on the section (the hidden ones left out). */
  spotCount: (s: Section) => number
  badge?: ReactNode
  /** The section limits form (analysts only). */
  tools?: ReactNode
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(true)
  const [page, setPage] = useState(0)
  const [reduced, setReduced] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const pages = Math.max(1, Math.ceil(sections.length / PAGE))
  const current = Math.min(page, pages - 1)

  // a section chosen (here or on the map): show its page, and shrink while its grid is open below
  useEffect(() => {
    if (selected === null) { setReduced(false); return }
    const at = sections.findIndex((s) => s.index === selected)
    if (at >= 0) setPage(Math.floor(at / PAGE))
    setReduced(true)
    setOpen(true)
  }, [selected, sections])

  // keep the chosen row in sight inside the reduced table
  useEffect(() => {
    const box = scrollRef.current
    if (!box || !reduced || selected === null) return
    const row = box.querySelector<HTMLElement>(`[data-section="${selected}"]`)
    if (row) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2)
  }, [reduced, selected, current])

  const rows = sections.slice(current * PAGE, current * PAGE + PAGE)
  const from = sections.length ? current * PAGE + 1 : 0
  const to = Math.min(sections.length, (current + 1) * PAGE)

  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <div className={cn("flex flex-wrap items-end justify-between gap-3 px-4 py-3", open && "border-b border-border")}>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
                className="-mx-1 flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left text-sm font-semibold hover:bg-muted/60">
          {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
          <span>{t("arr.sections")} ({sections.length})</span>
          {badge}
          {!open && selected !== null && (
            <span className="ml-1 text-xs font-normal text-muted-foreground">· {t("arr.sec.chosen", { n: selected })}</span>
          )}
        </button>
        {open && tools}
      </div>

      {open && (
        <>
          {reduced && (
            <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">
              <span>{t("arr.sec.reduced", { n: selected ?? "" })}</span>
              <Button size="sm" variant="ghost" className="h-6 gap-1 px-2 text-xs" onClick={() => setReduced(false)}>
                <Maximize2 className="h-3 w-3" />{t("arr.sec.expand")}
              </Button>
            </div>
          )}
          {!reduced && selected !== null && (
            <div className="flex justify-end border-b border-border/60 px-4 py-1">
              <Button size="sm" variant="ghost" className="h-6 gap-1 px-2 text-xs text-muted-foreground" onClick={() => setReduced(true)}>
                <Minimize2 className="h-3 w-3" />{t("arr.sec.reduce")}
              </Button>
            </div>
          )}
          <div ref={scrollRef} className={cn("relative overflow-x-auto", reduced && "max-h-[13.5rem] overflow-y-auto")}>
            <table className="w-full text-sm">
              <thead className={cn(reduced && "sticky top-0 z-10 bg-card")}>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">{t("arr.col.section")}</th>
                  <th className="px-2 py-2 font-medium">{t("arr.col.km")}</th>
                  <th className="px-2 py-2 font-medium">{t("arr.col.road")}</th>
                  <th className="px-2 py-2 text-right font-medium">{t("arr.col.score")}</th>
                  <th className="px-2 py-2 font-medium">{t("arr.col.level")}</th>
                  <th className="px-2 py-2 font-medium">{t("arr.col.grid")}</th>
                  <th className="px-4 py-2 text-right font-medium">{t("arr.col.spots")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.index} data-section={s.index} onClick={() => onSelect(s.index)}
                      className={cn("cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/50", selected === s.index && "bg-primary/10")}>
                    <td className="px-4 py-2 font-medium">{s.index}</td>
                    <td className="whitespace-nowrap px-2 py-2 tabular-nums">{s.from_km.toFixed(1)} – {s.to_km.toFixed(1)} <span className="text-xs text-muted-foreground">({s.length_km.toFixed(1)} km)</span></td>
                    <td className="max-w-[22rem] px-2 py-2">
                      <span className="line-clamp-1">{[s.road, s.places.slice(0, 4).join(", ")].filter(Boolean).join(" · ") || "—"}</span>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{s.max ? `${(s.pct * 100).toFixed(0)} %` : "—"}</td>
                    <td className="px-2 py-2"><LevelBadge level={s.level} provisional={s.provisional} provisionalText={t("arr.provisional")} /></td>
                    <td className="px-2 py-2 text-xs tabular-nums text-muted-foreground">{s.grid_filled} / {s.grid_total}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{spotCount(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2 text-xs text-muted-foreground">
              <span className="tabular-nums">{t("arr.sec.range", { from, to, n: sections.length })}</span>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="ghost" className="h-7 w-7" disabled={current === 0}
                        aria-label={t("arr.sec.prev")} onClick={() => setPage(current - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                {Array.from({ length: pages }, (_, i) => (
                  <Button key={i} size="sm" variant={i === current ? "secondary" : "ghost"} className="h-7 min-w-7 px-2 tabular-nums"
                          aria-current={i === current ? "page" : undefined} onClick={() => setPage(i)}>
                    {i + 1}
                  </Button>
                ))}
                <Button size="icon" variant="ghost" className="h-7 w-7" disabled={current >= pages - 1}
                        aria-label={t("arr.sec.next")} onClick={() => setPage(current + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
