"use client"

/**
 * Route builder (ARR): the analyst draws an itinerary on the map — start, stops between, end — by
 * clicking the map or searching a place; points lettered A, B, C … in order, draggable, renamable,
 * reordered, removed, inserted between two others; the road through them routed as they go, with the
 * distance and time of each leg. When it looks right: name (proposed from the stops), classification
 * (a group of the route list: an existing one or a new one), notes, and "Validate the itinerary".
 * Also used to change an existing route.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { ArrowDown, ArrowUp, Check, Clock, Loader2, MapPin, Plus, Route as RouteIcon, X } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PlaceAutocomplete } from "@/components/place-autocomplete"
import { reversePlace, type Place } from "@/lib/routes-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { arrApi, type ArrRoute, type RoutePreviewOut, type Stop } from "@/lib/road-risk-api"
import type { BuilderPoint } from "./route-builder-map"

const BuilderMap = dynamic(() => import("./route-builder-map"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-muted" />,
})

const NEW_GROUP = "__new__"
const shortLabel = (label: string) => label.split(",").slice(0, 2).map((x) => x.trim()).filter(Boolean).join(", ")
const placeName = (label: string) => (label.split(",")[0] || label).trim()

export function RouteBuilder({ open, route, regions, saving, onClose, onSave }: {
  open: boolean
  route: ArrRoute | null
  regions: string[]
  saving: boolean
  onClose: () => void
  onSave: (v: { name: string; region: string | null; stops: Stop[]; notes: string | null }) => void
}) {
  const { t, lang } = useI18n()
  const [points, setPoints] = useState<BuilderPoint[]>([])
  const [insertAt, setInsertAt] = useState<number | null>(null)
  const [name, setName] = useState("")
  const [nameEdited, setNameEdited] = useState(false)
  const [group, setGroup] = useState<string>("")
  const [newGroup, setNewGroup] = useState("")
  const [notes, setNotes] = useState("")
  const [preview, setPreview] = useState<RoutePreviewOut | null>(null)
  const [routing, setRouting] = useState(false)
  const [routeError, setRouteError] = useState<string | null>(null)
  const [search, setSearch] = useState<Place | null>(null)
  const [fitKey, setFitKey] = useState(0)          // +1: the map shows every point (search, route opened)
  const seq = useRef(0)

  useEffect(() => {
    if (!open) return
    setPoints((route?.stops ?? []).map((s) => ({ lat: s.lat, lon: s.lon, label: s.label })))
    setName(route?.name ?? "")
    setNameEdited(!!route)
    setGroup(route?.region ?? "")
    setNewGroup("")
    setNotes(route?.notes ?? "")
    setInsertAt(null)
    setPreview(null)
    setRouteError(null)
    setSearch(null)
    setFitKey((k) => k + 1)
  }, [open, route])

  // the name follows the stops until the analyst writes their own
  const proposed = useMemo(() => points.map((p) => placeName(p.label)).filter(Boolean).join(" – "), [points])
  useEffect(() => { if (!nameEdited) setName(proposed) }, [proposed, nameEdited])

  // the road through the points, routed shortly after each change
  const key = points.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(";")
  useEffect(() => {
    if (!open) return
    if (points.length < 2) { setPreview(null); setRouteError(null); return }
    const n = ++seq.current
    setRouting(true)
    const timer = setTimeout(() => {
      arrApi.routePreview(points.map((p) => ({ lat: p.lat, lon: p.lon })))
        .then((r) => { if (n === seq.current) { setPreview(r); setRouteError(null) } })
        .catch(() => { if (n === seq.current) { setPreview(null); setRouteError(t("arr.build.noRoute")) } })
        .finally(() => { if (n === seq.current) setRouting(false) })
    }, 450)
    return () => clearTimeout(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, open])

  const addPoint = (p: BuilderPoint) => {
    setPoints((list) => {
      const at = insertAt == null ? list.length : Math.min(insertAt, list.length)
      return [...list.slice(0, at), p, ...list.slice(at)]
    })
    setInsertAt(null)
  }
  /** A click on the map: a point there, named from the nearest place once known. */
  const addAt = async (lat: number, lon: number) => {
    const tmp: BuilderPoint = { lat, lon, label: "" }
    addPoint(tmp)
    const place = await reversePlace(lat, lon, lang)
    setPoints((list) => list.map((p) => (p === tmp ? { ...p, label: shortLabel(place.label) } : p)))
  }
  const move = async (i: number, lat: number, lon: number) => {
    setPoints((list) => list.map((p, k) => (k === i ? { ...p, lat, lon } : p)))
    const place = await reversePlace(lat, lon, lang)
    setPoints((list) => list.map((p, k) => (k === i && p.lat === lat && p.lon === lon ? { ...p, label: shortLabel(place.label) } : p)))
  }
  const swap = (i: number, j: number) => setPoints((list) => {
    const x = [...list]; [x[i], x[j]] = [x[j], x[i]]; return x
  })

  const region = group === NEW_GROUP ? newGroup.trim() : group
  const valid = points.length >= 2 && name.trim().length > 0 && !routeError
  const hint = insertAt != null
    ? t("arr.build.hintInsert", { a: String.fromCharCode(64 + insertAt), b: String.fromCharCode(65 + insertAt) })
    : points.length === 0 ? t("arr.build.hintStart") : points.length === 1 ? t("arr.build.hintEnd") : t("arr.build.hintMore")
  const letter = (i: number) => String.fromCharCode(65 + (i % 26))
  const role = (i: number) => (i === 0 ? t("arr.build.start") : i === points.length - 1 ? t("arr.build.end") : t("arr.build.via"))

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent showCloseButton={false}
        className="flex h-[100dvh] max-h-[100dvh] max-w-full flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[92vh] sm:max-w-[calc(100%-2rem)] sm:rounded-xl lg:flex-row xl:max-w-7xl">
        {/* steps */}
        <div className="order-2 flex min-h-0 flex-1 flex-col border-t border-border bg-card lg:order-1 lg:w-[26rem] lg:flex-none lg:border-r lg:border-t-0">
          <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <DialogTitle className="flex items-center gap-2 text-base font-semibold"><RouteIcon className="h-4 w-4" />
                {route ? t("arr.build.editTitle") : t("arr.build.title")}</DialogTitle>
              <DialogDescription className="mt-0.5 text-xs">{t("arr.build.intro")}</DialogDescription>
            </div>
            <Button variant="ghost" size="icon" className="-mr-2 h-8 w-8 shrink-0" onClick={onClose} aria-label={t("arr.cancel")}><X className="h-4 w-4" /></Button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
            {/* remounted after each place added: the field is empty again */}
            <PlaceAutocomplete key={`search-${points.length}`} value={search} compact
                               placeholder={insertAt != null ? t("arr.build.searchInsert") : t("arr.build.search")}
                               onChange={(p) => { if (p) { addPoint({ lat: p.lat, lon: p.lon, label: shortLabel(p.label) }); setSearch(null); setFitKey((k) => k + 1) } }} />

            {points.length === 0 && (
              <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                <MapPin className="mx-auto mb-1 h-5 w-5" />{t("arr.build.empty")}
              </div>
            )}

            <ol className="space-y-0">
              {points.map((p, i) => (
                <li key={i}>
                  <div className={cn("flex items-center gap-2 rounded-lg border border-border bg-card p-2", insertAt === i && "border-t-2 border-t-fuchsia-500")}>
                    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white",
                      i === 0 ? "bg-emerald-600" : i === points.length - 1 && points.length > 1 ? "bg-slate-900" : "bg-slate-600")}>
                      {letter(i)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{role(i)}</span>
                      <Input className="h-7 text-sm" value={p.label} placeholder={t("arr.build.labelPh")} maxLength={160}
                             onChange={(e) => setPoints((list) => list.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
                    </div>
                    <div className="flex shrink-0 flex-col">
                      <Button variant="ghost" size="icon" className="h-6 w-6" disabled={i === 0} onClick={() => swap(i, i - 1)} aria-label={t("arr.dlg.moveUp")}><ArrowUp className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-6 w-6" disabled={i === points.length - 1} onClick={() => swap(i, i + 1)} aria-label={t("arr.build.moveDown")}><ArrowDown className="h-3.5 w-3.5" /></Button>
                    </div>
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setPoints((list) => list.filter((_, k) => k !== i))} aria-label={t("arr.dlg.removeStop")}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {i < points.length - 1 && (
                    <div className="flex items-center gap-2 py-1 pl-3">
                      <span className="h-6 border-l-2 border-dashed border-border" />
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {preview?.legs[i] ? `${preview.legs[i].km.toFixed(0)} km · ${fmtMin(preview.legs[i].min)}` : routing ? "…" : ""}
                      </span>
                      <button type="button" onClick={() => setInsertAt(insertAt === i + 1 ? null : i + 1)}
                              className={cn("ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] hover:bg-muted",
                                insertAt === i + 1 ? "bg-fuchsia-500/10 font-medium text-fuchsia-700" : "text-primary")}>
                        <Plus className="h-3 w-3" />{insertAt === i + 1 ? t("arr.build.insertOn") : t("arr.build.insert")}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ol>

            {points.length >= 2 && (
              <div className="flex items-center gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                {routing ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : <RouteIcon className="h-4 w-4 text-primary" />}
                {preview ? (
                  <span className="tabular-nums"><b>{preview.length_km.toFixed(0)} km</b> · <Clock className="inline h-3.5 w-3.5" /> {fmtMin(preview.duration_min)}</span>
                ) : <span className="text-muted-foreground">{routeError ?? t("arr.build.routing")}</span>}
              </div>
            )}

            <div className="space-y-3 border-t border-border pt-3">
              <div className="space-y-1">
                <Label htmlFor="rb-name" className="text-xs">{t("arr.dlg.name")}</Label>
                <Input id="rb-name" value={name} maxLength={200} onChange={(e) => { setName(e.target.value); setNameEdited(true) }} />
                {nameEdited && proposed && name !== proposed && (
                  <button type="button" className="text-[11px] text-primary hover:underline" onClick={() => { setNameEdited(false); setName(proposed) }}>
                    {t("arr.build.useProposed")}
                  </button>
                )}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("arr.build.group")}</Label>
                <Select value={group || "__none__"} onValueChange={(v) => setGroup(v === "__none__" ? "" : v)}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">{t("arr.build.noGroup")}</SelectItem>
                    {regions.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                    <SelectItem value={NEW_GROUP}>{t("arr.build.newGroup")}</SelectItem>
                  </SelectContent>
                </Select>
                {group === NEW_GROUP && (
                  <Input className="h-8" autoFocus maxLength={80} placeholder={t("arr.build.newGroupPh")} value={newGroup} onChange={(e) => setNewGroup(e.target.value)} />
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="rb-notes" className="text-xs">{t("arr.dlg.notes")}</Label>
                <Textarea id="rb-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border p-3">
            <Button variant="ghost" onClick={onClose}>{t("arr.cancel")}</Button>
            <Button className="gap-1.5" disabled={!valid || saving}
                    onClick={() => onSave({ name: name.trim(), region: region || null, notes: notes.trim() || null,
                      stops: points.map((p) => ({ label: p.label.trim() || `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`, lat: p.lat, lon: p.lon })) })}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{t("arr.build.validate")}
            </Button>
          </div>
        </div>

        {/* map */}
        <div className="relative order-1 h-[42vh] shrink-0 bg-muted lg:order-2 lg:h-auto lg:min-w-0 lg:flex-1">
          <BuilderMap points={points} line={preview?.line ?? null} routing={routing} onAdd={addAt} onMove={move} hint={hint} fitKey={fitKey} />
        </div>
      </DialogContent>
    </Dialog>
  )
}

function fmtMin(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return `${h} h ${String(min % 60).padStart(2, "0")}`
}
