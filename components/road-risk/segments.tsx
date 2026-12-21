"use client"

/**
 * The analyst's segments of a route (ARR, Routes tab): named stretches A′ → B′ placed on the map. Each
 * one shows what lies inside it — its risk index (annex 4 formula on the km of the specification's
 * sections it covers), the sections covered, the black spots, the validated hazards, accident reports,
 * fleet black spots and exceptions by type, the bends / series / bridges of the map and of the videos.
 * Placing one: "New segment", then two clicks on the map (start, end). Each end gets the place there (the
 * stop, else the nearest locality on the route) — editable — and a letter for the map (A, B … on the stops;
 * A′, A″ … between them): lists read « Édéa (A′) », the map shows only the letter.
 */
import { useState } from "react"
import { Check, ChevronDown, ChevronUp, MapPin, Pencil, Plus, Trash2, X } from "lucide-react"
import { InfoTip } from "@/components/info-tip"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  endName, LEVEL_COLOURS, type AnalysisResult, type Catalogue, type LatLon, type Segment, type SegmentEnd, type SegmentEndIn,
  type SegmentIn, type Stop,
} from "@/lib/road-risk-api"
import { LevelBadge, SectionGrid } from "./section-grid"
import { SEGMENT_COLOUR } from "./segment-colour"

export type KmPoint = [number, number, number]          // km, lat, lon
export type DraftPoint = { lat: number; lon: number; km: number; label: string; place: string }

const PRIMES = ["′", "″", "‴", "⁗"]
const NEAR_STOP_KM = 0.3
const IN_PLACE_KM = 1.5                                  // a locality this close (along the route): "at" it
const NEAR_PLACE_KM = 5                                  // up to this: "near" it; further: the PK alone

/** The route line with its km, from the sections' geometry (as the server places segments). */
export function lineOf(res: AnalysisResult | null): KmPoint[] {
  const out: KmPoint[] = []
  for (const s of res?.sections ?? []) {
    const kms = s.geometry_km?.length === s.geometry.length ? s.geometry_km : null
    s.geometry.forEach(([la, lo], i) => {
      const km = kms ? kms[i] : i === s.geometry.length - 1 ? s.to_km : Math.min(s.from_km + 0.1 * i, s.to_km)
      if (out.length && Math.abs(out[out.length - 1][0] - km) < 1e-6) return
      out.push([km, la, lo])
    })
  }
  return out
}

/** The point of the route nearest to (lat, lon): [km, distance in m, lat, lon]. */
export function snap(line: KmPoint[], lat: number, lon: number): [number, number, number, number] | null {
  if (line.length < 2) return null
  const k = Math.cos((lat * Math.PI) / 180)
  let best: [number, number, number, number] = [line[0][0], Infinity, line[0][1], line[0][2]]
  for (let i = 0; i < line.length - 1; i++) {
    const [ka, la, lo] = line[i], [kb, lb, mb] = line[i + 1]
    const ax = (lo - lon) * k, ay = la - lat, bx = (mb - lon) * k, by = lb - lat
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy
    const f = l2 === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / l2))
    const d = Math.hypot(ax + f * dx, ay + f * dy) * (Math.PI / 180) * 6_371_000
    if (d < best[1]) best = [ka + f * (kb - ka), d, la + f * (lb - la), lo + f * (mb - lo)]
  }
  return best
}

/** A name for a point at `km`: the stop's letter when on a stop, else the letter of the stop before it
 * with primes (A′, A″ …) not used yet. */
export function proposeLabel(km: number, stopsKm: number[], used: Set<string>): string {
  const near = stopsKm.findIndex((s) => Math.abs(s - km) <= NEAR_STOP_KM)
  if (near >= 0) return String.fromCharCode(65 + (near % 26))
  let before = 0
  stopsKm.forEach((s, i) => { if (s <= km) before = i })
  const letter = String.fromCharCode(65 + (before % 26))
  for (const p of PRIMES) if (!used.has(letter + p)) return letter + p
  return `${letter}${PRIMES[0]}${used.size}`
}

/** The place at `km` on the route, in words: the stop there, else the nearest locality (OpenStreetMap)
 * — « près de … » a little further — else its PK. */
export function placeAt(res: AnalysisResult | null, stops: Stop[], stopKms: number[], km: number,
  near: (name: string) => string): string {
  const s = stopKms.findIndex((x) => Math.abs(x - km) <= NEAR_STOP_KM)
  if (s >= 0 && stops[s]?.label) return stops[s].label
  let best: { name: string; d: number } | null = null
  for (const p of res?.places ?? []) {
    const d = Math.abs(p.km - km)
    if (!best || d < best.d) best = { name: p.name, d }
  }
  if (best && best.d <= IN_PLACE_KM) return best.name
  if (best && best.d <= NEAR_PLACE_KM) return near(best.name)
  // results computed before the list of localities: the section's first locality
  const sec = res?.sections.find((x) => km >= x.from_km && km <= x.to_km)
  if (!res?.places && sec?.places[0]) return near(sec.places[0])
  return `PK ${km.toFixed(1)}`
}

/** A segment end as sent back: its letter, place and point. */
export const endIn = (e: SegmentEnd | DraftPoint, place?: string): SegmentEndIn =>
  ({ label: e.label, place: (place ?? e.place ?? "").trim() || null, lat: e.lat, lon: e.lon })

/** The place of a segment end, its map letter beside it in brackets (the letter is not edited here). */
export function EndInput({ id, letter, value, onChange, label }: {
  id?: string; letter: string | null; value: string; onChange: (v: string) => void; label?: string
}) {
  return (
    <div className="relative">
      <Input id={id} className="h-8 pr-12" maxLength={120} value={value} aria-label={label}
             onChange={(e) => onChange(e.target.value)} />
      {letter && (
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-fuchsia-700 dark:text-fuchsia-400"
              title={letter}>({letter})</span>
      )}
    </div>
  )
}

export function stopsKm(line: KmPoint[], stops: Stop[]): number[] {
  return stops.map((s) => snap(line, s.lat, s.lon)?.[0] ?? 0)
}

export function Segments({
  segments, res, catalogue, canEdit, saving, selectedId, onSelect, draft, onStartDraft, onCancelDraft, onSave, fleetTypeLabel,
  placeOf, onGridChange, onOpenSection,
}: {
  segments: Segment[]
  res: AnalysisResult | null
  catalogue: Catalogue | null
  canEdit: boolean
  saving: boolean
  selectedId: string | null
  onSelect: (id: string | null) => void
  draft: DraftPoint[] | null
  onStartDraft: () => void
  onCancelDraft: () => void
  onSave: (list: SegmentIn[]) => Promise<boolean>
  fleetTypeLabel: (k: string) => string
  /** The place at a km of the route, in words (for ends saved before places were kept). */
  placeOf: (km: number) => string
  /** A field-survey value changed in a segment's grid: saved on the section it is taken from. */
  onGridChange: (sectionKey: string, criterion: string, v: { value?: string | null; note?: string | null } | null) => void
  onOpenSection: (index: number) => void
}) {
  const { t } = useI18n()
  const levelLabel = (lv: number) => catalogue?.levels[String(lv)] ?? ""
  // name null: made from the two places as they are typed
  const [form, setForm] = useState<{ name: string | null; from: string; to: string; note: string } | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const asIn = (s: Segment): SegmentIn => ({ id: s.id, name: s.name, note: s.note, from: endIn(s.from), to: endIn(s.to) })

  const ready = draft && draft.length === 2
  const f = form ?? (ready ? { name: null, from: draft![0].place, to: draft![1].place, note: "" } : null)
  const draftName = f && ready ? f.name ?? `${endName({ label: draft![0].label, place: f.from.trim() })} → ${endName({ label: draft![1].label, place: f.to.trim() })}` : ""

  const saveDraft = async () => {
    if (!draft || draft.length !== 2 || !f) return
    const [a, b] = draft[0].km <= draft[1].km ? [draft[0], draft[1]] : [draft[1], draft[0]]
    const [pa, pb] = draft[0].km <= draft[1].km ? [f.from, f.to] : [f.to, f.from]
    const ok = await onSave([...segments.map(asIn), {
      name: draftName.trim() || null, note: f.note.trim() || null, from: endIn(a, pa), to: endIn(b, pb),
    }])
    if (ok) setForm(null)
  }

  return (
    <section className="@container rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <span className="h-2.5 w-5 rounded-sm" style={{ background: SEGMENT_COLOUR, opacity: 0.6 }} />
            {t("arr.seg.title")} ({segments.length})
            <InfoTip className="-ml-1">{t("arr.seg.intro")}</InfoTip>
          </h3>
        </div>
        {canEdit && !draft && (
          <Button size="sm" variant="outline" className="gap-1" onClick={onStartDraft} disabled={saving}>
            <Plus className="h-4 w-4" />{t("arr.seg.new")}
          </Button>
        )}
      </div>

      {!res && <p className="px-4 py-3 text-sm text-muted-foreground">{t("arr.seg.computedOnNew")}</p>}

      {draft && (
        <div className="border-b border-border bg-fuchsia-500/5 px-4 py-3">
          {!ready ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm">
                <MapPin className="h-4 w-4 text-fuchsia-600" />
                {draft.length === 0 ? t("arr.seg.pickStart") : t("arr.seg.pickEnd", { a: endName(draft[0]), km: draft[0].km.toFixed(1) })}
              </p>
              <Button size="sm" variant="ghost" onClick={() => { setForm(null); onCancelDraft() }}>{t("arr.cancel")}</Button>
            </div>
          ) : f && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 @xl:grid-cols-[13rem_13rem_minmax(0,1fr)]">
                <div className="space-y-1">
                  <Label htmlFor="seg-from" className="text-xs">{t("arr.seg.from")} · PK {draft![0].km.toFixed(1)}</Label>
                  <EndInput id="seg-from" letter={draft![0].label} value={f.from} onChange={(v) => setForm({ ...f, from: v })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="seg-to" className="text-xs">{t("arr.seg.to")} · PK {draft![1].km.toFixed(1)}</Label>
                  <EndInput id="seg-to" letter={draft![1].label} value={f.to} onChange={(v) => setForm({ ...f, to: v })} />
                </div>
                <div className="col-span-2 space-y-1 @xl:col-span-1">
                  <Label htmlFor="seg-name" className="text-xs">{t("arr.seg.name")}</Label>
                  <Input id="seg-name" className="h-8" maxLength={120} value={draftName} onChange={(e) => setForm({ ...f, name: e.target.value })} />
                </div>
              </div>
              <Textarea rows={2} placeholder={t("arr.seg.notePh")} maxLength={2000} value={f.note} onChange={(e) => setForm({ ...f, note: e.target.value })} />
              <div className="flex gap-2">
                <Button size="sm" className="gap-1" onClick={saveDraft} disabled={saving}><Check className="h-4 w-4" />{t("arr.save")}</Button>
                <Button size="sm" variant="ghost" onClick={() => { setForm(null); onCancelDraft() }}>{t("arr.cancel")}</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {res && segments.length === 0 && !draft && (
        <p className="px-4 py-3 text-sm text-muted-foreground">{t("arr.seg.none")}</p>
      )}

      <ul className="divide-y divide-border">
        {segments.map((s) => {
          const open = s.id === selectedId
          const c = s.counts ?? {}
          const chips = ([
            ["black_spots", "arr.seg.c.blackSpots"], ["potholes", "arr.seg.c.potholes"], ["accidents", "arr.seg.c.accidents"],
            ["fleet_events", "arr.seg.c.fleetEvents"], ["fleet_black_spots", "arr.seg.c.fleetSpots"],
            ["sharp_bends", "arr.seg.c.sharpBends"], ["observed_bends", "arr.seg.c.observedBends"], ["bridges", "arr.seg.c.bridges"],
          ] as const).filter(([k]) => (c[k] ?? 0) > 0)
          return (
            <li key={s.id} className={cn(open && "bg-primary/5")}>
              <button type="button" onClick={() => onSelect(open ? null : s.id)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/40">
                <span className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{ background: SEGMENT_COLOUR, opacity: open ? 0.9 : 0.5 }} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span className="text-sm font-medium">{s.name}</span>
                    {s.off_route && <span className="text-xs text-destructive">{t("arr.seg.offRoute")}</span>}
                  </span>
                  <span className="block text-xs tabular-nums text-muted-foreground">
                    {endName({ ...s.from, place: s.from.place ?? placeOf(s.from.km) })} → {endName({ ...s.to, place: s.to.place ?? placeOf(s.to.km) })} · PK {s.from.km.toFixed(1)} – {s.to.km.toFixed(1)}
                    {s.length_km != null && <> · {s.length_km.toFixed(1)} km</>}
                  </span>
                  {chips.length > 0 && !open && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {chips.map(([k, label]) => (
                        <span key={k} className="rounded bg-muted px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground">
                          {t(label, { n: c[k] })}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {s.score && (
                    <span className="flex flex-col items-end gap-0.5">
                      <LevelBadge level={s.score.level} label={s.score.level ? levelLabel(s.score.level) : undefined} />
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {Math.round(s.score.pct * 100)} %{s.score.provisional ? ` · ${t("arr.provisional")}` : ""}
                      </span>
                    </span>
                  )}
                  {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                </span>
              </button>
              {open && (
                <SegmentDetail s={s} res={res} catalogue={catalogue} levelLabel={levelLabel} canEdit={canEdit} saving={saving} fleetTypeLabel={fleetTypeLabel}
                               placeOf={placeOf} onGridChange={onGridChange} onOpenSection={onOpenSection}
                               editing={editing === s.id} confirmDelete={confirmDelete === s.id}
                               onEdit={() => setEditing(s.id)} onCancelEdit={() => setEditing(null)}
                               onSaveEdit={async (v) => {
                                 const ok = await onSave(segments.map((x) => x.id === s.id ? { ...asIn(x), name: v.name, note: v.note,
                                   from: endIn(x.from, v.from), to: endIn(x.to, v.to) } : asIn(x)))
                                 if (ok) setEditing(null)
                               }}
                               onAskDelete={() => setConfirmDelete(s.id)} onCancelDelete={() => setConfirmDelete(null)}
                               onDelete={async () => {
                                 const ok = await onSave(segments.filter((x) => x.id !== s.id).map(asIn))
                                 if (ok) { setConfirmDelete(null); onSelect(null) }
                               }} />
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function SegmentDetail({ s, res, catalogue, levelLabel, canEdit, saving, editing, confirmDelete, fleetTypeLabel,
  placeOf, onGridChange, onOpenSection, onEdit, onCancelEdit, onSaveEdit, onAskDelete, onCancelDelete, onDelete }: {
  s: Segment; res: AnalysisResult | null; catalogue: Catalogue | null; levelLabel: (lv: number) => string
  canEdit: boolean; saving: boolean; editing: boolean; confirmDelete: boolean
  fleetTypeLabel: (k: string) => string
  placeOf: (km: number) => string
  onGridChange: (sectionKey: string, criterion: string, v: { value?: string | null; note?: string | null } | null) => void
  onOpenSection: (index: number) => void
  onEdit: () => void; onCancelEdit: () => void; onSaveEdit: (v: { name: string; from: string; to: string; note: string | null }) => void
  onAskDelete: () => void; onCancelDelete: () => void; onDelete: () => void
}) {
  const { t } = useI18n()
  const [v, setV] = useState({ name: s.name, from: s.from.place ?? placeOf(s.from.km), to: s.to.place ?? placeOf(s.to.km), note: s.note ?? "" })
  const [showGrid, setShowGrid] = useState(false)
  // the field-survey values of a segment are those of the section covering most of it: edited there
  const survey = res?.sections.find((x) => x.index === s.score?.survey_section) ?? null
  const c = s.counts ?? {}
  const spots = (res?.black_spots ?? []).filter((x) => (s.black_spots ?? []).includes(x.id))
  const visible = (res?.black_spots ?? []).filter((x) => !x.hidden)
  const groups: { title: string; rows: [string, number, number?][] }[] = [
    { title: t("arr.seg.g.road"), rows: [[t("arr.seg.r.bends"), c.bends ?? 0, c.sharp_bends], [t("arr.seg.r.series"), c.bend_series ?? 0],
      [t("arr.seg.r.bridges"), c.bridges ?? 0]] },
    { title: t("arr.seg.g.videos"), rows: [[t("arr.seg.r.bends"), c.observed_bends ?? 0, c.observed_sharp_bends],
      [t("arr.seg.r.series"), c.observed_series ?? 0], [t("arr.seg.r.bridgeAfterBend"), c.observed_bridges ?? 0]] },
    { title: t("arr.seg.g.hazards"), rows: [[t("arr.seg.r.potholes"), c.potholes ?? 0], [t("arr.seg.r.signs"), c.traffic_signs ?? 0],
      [t("arr.seg.r.parked"), c.parked_vehicles ?? 0], [t("arr.seg.r.bumps"), c.speed_bumps ?? 0]] },
    { title: t("arr.seg.g.accidents"), rows: [[t("arr.seg.r.accidents"), c.accidents ?? 0], [t("arr.seg.r.fleetSpots"), c.fleet_black_spots ?? 0],
      [t("arr.seg.r.fleetEvents"), c.fleet_events ?? 0]] },
  ]
  return (
    <div className="space-y-4 px-4 pb-4 pl-10">
      {editing ? (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="grid grid-cols-2 gap-2 @xl:grid-cols-[13rem_13rem_minmax(0,1fr)]">
            <EndInput letter={s.from.label} value={v.from} onChange={(x) => setV({ ...v, from: x })} label={t("arr.seg.from")} />
            <EndInput letter={s.to.label} value={v.to} onChange={(x) => setV({ ...v, to: x })} label={t("arr.seg.to")} />
            <Input className="col-span-2 h-8 @xl:col-span-1" maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label={t("arr.seg.name")} />
          </div>
          <Textarea rows={2} maxLength={2000} value={v.note} placeholder={t("arr.seg.notePh")} onChange={(e) => setV({ ...v, note: e.target.value })} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => onSaveEdit({ ...v, note: v.note.trim() || null })} disabled={saving}>{t("arr.save")}</Button>
            <Button size="sm" variant="ghost" onClick={onCancelEdit}>{t("arr.cancel")}</Button>
          </div>
        </div>
      ) : (
        <>
          {s.note && <p className="text-sm italic text-muted-foreground">{s.note}</p>}
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={onEdit}><Pencil className="h-3.5 w-3.5" />{t("arr.seg.edit")}</Button>
              {confirmDelete ? (
                <>
                  <Button size="sm" variant="destructive" className="h-7 gap-1 text-xs" onClick={onDelete} disabled={saving}><Trash2 className="h-3.5 w-3.5" />{t("arr.seg.confirmDelete")}</Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onCancelDelete}><X className="h-3.5 w-3.5" /></Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-destructive" onClick={onAskDelete}><Trash2 className="h-3.5 w-3.5" />{t("arr.seg.delete")}</Button>
              )}
            </div>
          )}
        </>
      )}

      {/* its risk level: its own annex 3 grid; beside it, the annex 4 formula on the sections it covers */}
      {s.score && (
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <h4 className="text-xs font-semibold text-muted-foreground">{t("arr.seg.levelTitle")}</h4>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <LevelBadge level={s.score.level} label={s.score.level ? levelLabel(s.score.level) : undefined}
                        provisional={s.score.provisional} provisionalText={t("arr.provisional")} />
            <span className="text-lg font-semibold tabular-nums">{Math.round(s.score.pct * 100)} %</span>
          </div>
          <RiskMeter pct={s.score.pct} level={s.score.level} />
          <p className="mt-2 text-xs text-muted-foreground">
            {s.score.method === "grid"
              ? <>{t("arr.seg.byGrid", { n: s.score.grid_filled ?? 0, total: s.score.grid_total ?? 0 })}
                  {s.score.max ? ` · ${t("arr.seg.points", { total: s.score.total ?? 0, max: s.score.max })}` : ""}
                  {s.score.survey_section ? ` · ${t("arr.seg.survey", { n: s.score.survey_section })}` : ""}</>
              : t("arr.seg.bySectionsOnly")}
          </p>
          {s.by_sections && s.score.method === "grid" && (
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
              <span>{t("arr.seg.bySections")}</span>
              <LevelBadge level={s.by_sections.level} />
              <span className="tabular-nums">{Math.round(s.by_sections.pct * 100)} %</span>
            </p>
          )}
          {s.grid && catalogue && (
            <Button size="sm" variant="outline" className="mt-3 h-7 gap-1 text-xs" onClick={() => setShowGrid((x) => !x)}>
              {showGrid ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showGrid ? t("arr.seg.hideGrid") : t("arr.seg.showGrid")}
            </Button>
          )}
        </div>
      )}
      {showGrid && s.grid && catalogue && s.score && survey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/5 px-3 py-2 text-xs">
          <span>{t(canEdit ? "arr.seg.gridEdit" : "arr.seg.gridFrom", { n: survey.index, from: survey.from_km.toFixed(1), to: survey.to_km.toFixed(1) })}</span>
          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onOpenSection(survey.index)}>
            {t("arr.seg.openSection", { n: survey.index })}
          </Button>
        </div>
      )}
      {showGrid && s.grid && catalogue && s.score && (
        <SectionGrid catalogue={catalogue} canEdit={canEdit && !!survey} saving={saving} onClose={() => setShowGrid(false)}
                     onChange={(crit, val) => survey && onGridChange(survey.key, crit, val)}
                     title={t("arr.seg.gridTitle", { name: s.name, from: s.from.km.toFixed(1), to: s.to.km.toFixed(1) })}
                     section={{ index: 0, key: s.id, from_km: s.from.km, to_km: s.to.km, length_km: s.length_km ?? 0,
                       start: [s.from.lat, s.from.lon], end: [s.to.lat, s.to.lon], values: s.grid,
                       total: s.score.total ?? 0, max: s.score.max ?? 0, pct: s.score.pct, level: s.score.level,
                       filled: 0, grid_filled: s.score.grid_filled ?? 0, grid_total: s.score.grid_total ?? 0,
                       provisional: s.score.provisional, black_spots: s.black_spots ?? [], places: [], road: null, filmed: 0, geometry: [] }} />
      )}

      {/* the sections it covers */}
      {!!s.sections?.length && (
        <div className="rounded-lg border border-border p-3">
          <h4 className="text-xs font-semibold text-muted-foreground">{t("arr.seg.sectionsTitle")}</h4>
          <table className="mt-1.5 w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 pr-2 font-medium">{t("arr.col.section")}</th>
                <th className="py-1 pr-2 font-medium">{t("arr.col.km")}</th>
                <th className="py-1 pr-2 text-right font-medium">{t("arr.seg.covered")}</th>
                <th className="py-1 font-medium">{t("arr.col.level")}</th>
              </tr>
            </thead>
            <tbody>
              {s.sections.map((x) => (
                <tr key={x.index} className="border-t border-border/60">
                  <td className="py-1.5 pr-2">{x.index}{x.road ? <span className="text-muted-foreground"> · {x.road}</span> : null}</td>
                  <td className="py-1.5 pr-2 tabular-nums">{x.from_km.toFixed(1)} – {x.to_km.toFixed(1)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{x.overlap_km.toFixed(1)} km</td>
                  <td className="py-1.5"><LevelBadge level={x.level} provisional={x.provisional} provisionalText={t("arr.provisional")} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* what lies inside */}
      <div className="grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-4">
        {groups.map((g) => (
          <div key={g.title} className="rounded-lg border border-border p-3">
            <h4 className="text-xs font-semibold text-muted-foreground">{g.title}</h4>
            <dl className="mt-1.5 space-y-1 text-sm">
              {g.rows.map(([label, n, sub]) => (
                <div key={label} className="flex items-baseline justify-between gap-2">
                  <dt className={cn(!n && "text-muted-foreground")}>{label}</dt>
                  <dd className="tabular-nums font-medium">{n}{sub ? <span className="ml-1 text-xs font-normal text-muted-foreground">({t("arr.seg.sharp", { n: sub })})</span> : null}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>

      {!!Object.keys(s.fleet?.by_type ?? {}).length && (
        <div className="rounded-lg border border-border p-3">
          <h4 className="text-xs font-semibold text-muted-foreground">{t("arr.seg.fleetByType")}</h4>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {Object.entries(s.fleet!.by_type).map(([k, n]) => (
              <span key={k} className="rounded bg-muted px-2 py-0.5 text-xs">{fleetTypeLabel(k)} · <b className="tabular-nums">{n}</b></span>
            ))}
          </div>
        </div>
      )}

      {spots.length > 0 && (
        <div className="rounded-lg border border-border p-3">
          <h4 className="text-xs font-semibold text-muted-foreground">{t("arr.seg.spots", { n: spots.length })}</h4>
          <ul className="mt-1.5 space-y-1 text-sm">
            {spots.map((x) => (
              <li key={x.id} className="flex gap-2">
                <span className="w-6 shrink-0 text-right text-xs font-semibold tabular-nums text-muted-foreground">{visible.findIndex((y) => y.id === x.id) + 1}</span>
                <span className="tabular-nums text-xs text-muted-foreground">PK {x.km.toFixed(1)}</span>
                <span className="min-w-0">{x.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** The score on the specification's grid: four bands (< 25 %, 25–50 %, 50–75 %, ≥ 75 %), a marker at it. */
export function RiskMeter({ pct, level }: { pct: number; level: number | null }) {
  const x = Math.max(0, Math.min(1, pct)) * 100
  return (
    <div className="mt-2" aria-hidden="true">
      <div className="relative flex h-2 overflow-hidden rounded-full">
        {[1, 2, 3, 4].map((lv) => (
          <div key={lv} className="h-full flex-1" style={{ background: LEVEL_COLOURS[lv], opacity: level === lv ? 1 : 0.35 }} />
        ))}
      </div>
      <div className="relative h-3">
        <div className="absolute -top-[13px] h-4 w-1 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card" style={{ left: `${x}%` }} />
      </div>
      <div className="flex justify-between text-[10px] tabular-nums text-muted-foreground">
        <span>0</span><span>25</span><span>50</span><span>75</span><span>100 %</span>
      </div>
    </div>
  )
}

export type { LatLon }
