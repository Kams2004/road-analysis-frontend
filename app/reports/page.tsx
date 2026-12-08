"use client"

/**
 * Reports (Module 14, RRAP-13-011/012/013): PDF reports generated server-side
 * — AI hazards, community reports, historical risk, exception patterns (anonymous) and
 * collision prevention — filtered by type(s), status, period, area (cluster
 * zone / town) and path (road section or from → to, with a corridor). Next to
 * the form, a map shows what the PDF will draw with the current choices (POST
 * /reports/preview, read by the report's own code). Each generated PDF is kept
 * (history, paged: re-download, delete one, clear all).
 *
 * Rights: a report shows the data of another module, so only the types whose module the user may view
 * are offered (the others are not drawn at all, and the cards share the width between those left);
 * the API applies the same rule to the history. Without the right to add reports, only the history.
 */
import { offered } from "@/lib/hazard-kind"
import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle, ArrowLeftRight, Download, FileBarChart, FileText, Gauge, History, Loader2, Megaphone,
  Route, ShieldAlert, Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { PageShell } from "@/components/dashboard/page-shell"
import { PageHeader } from "@/components/page-header"
import { Panel, EmptyState } from "@/components/dashboard/panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { TablePagination } from "@/components/table-pagination"
import type { ReportPreview } from "@/components/reports/preview-map"
import { PlaceAutocomplete } from "@/components/place-autocomplete"
import { RouteSectionSelect, useRouteSections } from "@/components/route-search-bar"
import { parseUtc } from "@/components/dashboard/types"
import { useAuth } from "@/components/auth-provider"
import type { Place } from "@/lib/routes-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type ReportKey = "hazards" | "community" | "historical" | "driver_behaviour" | "collision"

interface TypeOption { value: string; count: number | null }
interface ReportType {
  key: ReportKey; module: string; allowed: boolean; types: TypeOption[]; statuses: string[]
  supports_path: boolean; supports_town: boolean; total: number | null
}
interface Options {
  sections: { id: string; name: string }[]
  zones: { id: number; name: string; kind: string }[]
  towns: string[]
  default_corridor_m: number
}
interface Report {
  id: string; report_type: ReportKey; title: string; filters: Record<string, any>; summary: Record<string, any>
  status: string; error: string | null; size_bytes: number | null; page_count: number | null
  created_by: string | null; created_at: string
}

const ICONS: Record<ReportKey, typeof FileText> = {
  hazards: AlertTriangle, community: Megaphone, historical: History, driver_behaviour: Gauge, collision: ShieldAlert,
}
const PERIODS = ["7d", "30d", "90d", "12m", "all", "custom"] as const
type PathMode = "none" | "section" | "route"
const NONE = "__none__"
const PAGE_SIZES = [10, 25, 50]

const ReportPreviewMap = dynamic(() => import("@/components/reports/preview-map"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-muted" />,
})

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/proxy/${path}`, { cache: "no-store", ...init })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const d = body?.detail
    throw new Error(typeof d === "string" ? d : d?.message || `HTTP ${res.status}`)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

async function downloadPdf(r: Report) {
  const res = await fetch(`/api/proxy/reports/${r.id}/download`, { cache: "no-store" })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const blob = await res.blob()
  const cd = res.headers.get("content-disposition") ?? ""
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? `report-${r.id.slice(0, 8)}.pdf`
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export default function ReportsPage() {
  return (
    <PageShell module="reports">
      <Reports />
    </PageShell>
  )
}

function Reports() {
  const { t, lang, locale } = useI18n()
  const { can } = useAuth()
  const canAdd = can("reports", "add")
  const canDelete = can("reports", "delete")

  const [types, setTypes] = useState<ReportType[]>([])
  const [options, setOptions] = useState<Options | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [kind, setKind] = useState<ReportKey>("hazards")

  // form
  const [title, setTitle] = useState("")
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [picked, setPicked] = useState<string[]>([])
  const [statuses, setStatuses] = useState<string[]>([])
  const [zoneId, setZoneId] = useState<string>(NONE)
  const [town, setTown] = useState<string>(NONE)
  const [pathMode, setPathMode] = useState<PathMode>("none")
  const [sectionId, setSectionId] = useState<string | null>(null)
  const [from, setFrom] = useState<Place | null>(null)
  const [to, setTo] = useState<Place | null>(null)
  const [corridor, setCorridor] = useState<string>("")
  const [images, setImages] = useState(true)
  const [language, setLanguage] = useState<string>(lang)
  const [busy, setBusy] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)

  // history
  const [history, setHistory] = useState<Report[]>([])
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])
  const [reload, setReload] = useState(0)
  const { sections } = useRouteSections()

  useEffect(() => { setLanguage(lang) }, [lang])

  useEffect(() => {
    Promise.all([api<ReportType[]>("reports/types"), api<Options>("reports/options")])
      .then(([ty, op]) => {
        setTypes(ty)
        setOptions(op)
        setCorridor(String(op.default_corridor_m))
        const first = ty.find((x) => x.allowed)
        if (first) setKind(first.key)
      })
      .catch((e: Error) => setLoadErr(e.message))
  }, [])

  useEffect(() => {
    setHistoryLoading(true)
    let stale = false
    api<{ total: number; items: Report[] }>(`reports?limit=${pageSize}&offset=${(page - 1) * pageSize}`)
      .then((d) => {
        if (stale) return
        // the last row of the last page was deleted: step back to the page that still has rows
        if (d.items.length === 0 && d.total > 0 && page > 1) { setPage(Math.ceil(d.total / pageSize)); return }
        setHistory(d.items)
        setHistoryTotal(d.total)
      })
      .catch(() => {})
      .finally(() => { if (!stale) setHistoryLoading(false) })
    return () => { stale = true }
  }, [reload, page, pageSize])

  // The counts on the tiles and next to each type follow the period of the form (same rule as the PDF).
  const countsQuery = period === "custom"
    ? [dateFrom && `date_from=${dateFrom}`, dateTo && `date_to=${dateTo}`].filter(Boolean).join("&")
    : period === "all" ? "" : `period=${period}`
  const countsLoaded = useRef(false)
  useEffect(() => {
    if (!countsLoaded.current) { countsLoaded.current = true; return }     // first load: done above
    let stale = false
    api<ReportType[]>(`reports/types${countsQuery ? `?${countsQuery}` : ""}`)
      .then((ty) => { if (!stale) setTypes(ty) })
      .catch(() => {})
    return () => { stale = true }
  }, [countsQuery])
  const inPeriod = countsQuery !== ""

  // Only the types whose data module the user may view are offered (the API refuses the others anyway).
  const allowed = useMemo(() => types.filter((x) => x.allowed), [types])
  const loaded = types.length > 0 || !!loadErr
  const current = allowed.find((x) => x.key === kind)
  useEffect(() => {
    // the chosen type is no longer offered (first load, or rights changed since): take the first one that is
    if (allowed.length && !allowed.some((x) => x.key === kind)) setKind(allowed[0].key)
  }, [allowed, kind])
  useEffect(() => { setPicked([]); setStatuses([]) }, [kind])
  useEffect(() => {
    if (current && !current.supports_path) setPathMode("none")
  }, [current])

  const typeLabel = useCallback((k: ReportKey, v: string) => {
    const key = k === "hazards" ? `pmap.type.${v}` : k === "community" ? `pmap.sig.type.${v}` : `dash.hist.type.${v}`
    const s = t(key)
    return s === key ? v.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : s
  }, [t])

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  /** The filters of the form as the API wants them, or why they are not complete yet. */
  const filters = useMemo((): { body: Record<string, unknown> } | { missing: string } => {
    const body: Record<string, unknown> = { report_type: kind, types: picked, statuses }
    if (period === "custom") {
      if (!dateFrom && !dateTo) return { missing: "rep.err.dates" }
      if (dateFrom) body.date_from = dateFrom
      if (dateTo) body.date_to = dateTo
    } else {
      body.period = period
    }
    if (zoneId !== NONE) body.zone_id = Number(zoneId)
    if (town !== NONE) body.town = town
    if (pathMode === "section") {
      if (!sectionId) return { missing: "rep.err.section" }
      body.path = { section_id: sectionId }
    } else if (pathMode === "route") {
      if (!from || !to) return { missing: "rep.err.route" }
      body.path = { from: { lat: from.lat, lon: from.lon, label: from.label }, to: { lat: to.lat, lon: to.lon, label: to.label } }
    }
    if (body.path) {
      const c = Number(corridor)
      if (c > 0) body.corridor_m = c            // out of range: the API says so (5 – 5000 m)
    }
    return { body }
  }, [kind, picked, statuses, period, dateFrom, dateTo, zoneId, town, pathMode, sectionId, from, to, corridor])

  // What the PDF will draw, asked again a moment after the last change of the form.
  const [preview, setPreview] = useState<ReportPreview | null>(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [previewErr, setPreviewErr] = useState<string | null>(null)
  const mapped = current?.key !== "collision"          // the collision report has no map: nothing to preview
  const ready = !!current && canAdd && mapped
  const previewKey = "body" in filters ? JSON.stringify({ ...filters.body, language: lang }) : null
  useEffect(() => {
    if (!ready || !previewKey) { setPreview(null); setPreviewErr(null); setPreviewBusy(false); return }
    const ctl = new AbortController()
    setPreviewBusy(true)
    const timer = setTimeout(() => {
      api<ReportPreview>("reports/preview", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: previewKey, signal: ctl.signal,
      })
        .then((d) => { setPreview(d); setPreviewErr(null); setPreviewBusy(false) })
        .catch((e: Error) => {
          if (ctl.signal.aborted) return
          setPreview(null); setPreviewErr(e.message); setPreviewBusy(false)
        })
    }, 400)
    return () => { clearTimeout(timer); ctl.abort() }
  }, [ready, previewKey])

  const generate = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormErr(null)
    if ("missing" in filters) { setFormErr(t(filters.missing)); return }
    const body: Record<string, unknown> = {
      ...filters.body, title: title.trim() || undefined, include_images: images, language,
    }
    setBusy(true)
    try {
      const rep = await api<Report>("reports", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      })
      await downloadPdf(rep)
      toast.success(t("rep.generated", { n: rep.page_count ?? 0 }))
      setPage(1)
      setReload((n) => n + 1)
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const [toDelete, setToDelete] = useState<Report | null>(null)
  const [deleting, setDeleting] = useState(false)
  const remove = (r: Report) => setToDelete(r)
  const confirmRemove = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await api(`reports/${toDelete.id}`, { method: "DELETE" })
      setToDelete(null)
      setReload((n) => n + 1)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setDeleting(false)
    }
  }

  const [clearOpen, setClearOpen] = useState(false)
  const [clearing, setClearing] = useState(false)
  const clearAll = async () => {
    setClearing(true)
    try {
      const d = await api<{ deleted: number }>("reports", { method: "DELETE" })
      toast.success(t("rep.cleared", { n: d.deleted }))
      setClearOpen(false)
      setPage(1)
      setReload((n) => n + 1)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setClearing(false)
    }
  }

  const when = (s: string) => parseUtc(s).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })
  const describe = (r: Report) => {
    const f = r.filters ?? {}
    const parts: string[] = []
    parts.push(f.date_from || f.date_to ? `${f.date_from ?? "…"} → ${f.date_to ?? "…"}` : t(`rep.period.${f.period ?? "all"}`))
    if (f.types?.length) parts.push(f.types.map((v: string) => typeLabel(r.report_type, v)).join(", "))
    if (f.resolved_path) parts.push(`${f.resolved_path.name} (${f.resolved_path.length_km} km, ±${f.resolved_path.corridor_m} m)`)
    if (f.zone_name) parts.push(f.zone_name)
    if (f.town) parts.push(f.town)
    return parts.join(" · ")
  }

  return (
    <>
      <PageHeader title={t("dash.nav.reports")} description={t("rep.subtitle")} />
      {loadErr && <p className="mb-3 text-sm text-destructive">{loadErr}</p>}

      {/* Report types the user may build — as many columns as fit, a single type lies flat */}
      {canAdd && allowed.length > 0 && (
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,13.5rem),1fr))]">
          {allowed.map((rt) => {
            const Icon = ICONS[rt.key] ?? FileText
            const active = rt.key === kind
            const alone = allowed.length === 1
            return (
              <button
                key={rt.key}
                type="button"
                aria-pressed={active}
                onClick={() => setKind(rt.key)}
                className={cn(
                  "flex gap-2 rounded-xl border bg-card p-4 text-left shadow-sm transition",
                  alone ? "flex-wrap items-center gap-x-4" : "flex-col items-start",
                  active ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/50",
                )}
              >
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  active ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className={cn("flex min-w-0 flex-col gap-1", alone && "flex-1 basis-64")}>
                  <span className="text-sm font-semibold text-foreground">{t(`rep.type.${rt.key}`)}</span>
                  <span className="text-xs leading-snug text-muted-foreground">{t(`rep.type.${rt.key}.desc`)}</span>
                </span>
                <span className={cn("text-xs font-medium text-muted-foreground tabular-nums", !alone && "mt-auto")}>
                  {t(inPeriod && rt.key !== "collision" ? "rep.inPeriod" : "rep.stored", { n: rt.total ?? 0 })}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* Nothing to build a report with: say why instead of an empty form */}
      {loaded && (!canAdd || allowed.length === 0) && (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm">
          {t(canAdd ? "rep.noData" : "rep.viewOnly")}
        </p>
      )}

      {(!loaded || (canAdd && allowed.length > 0)) && (
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        {/* Filters */}
        <Panel title={current ? t("rep.form.title", { type: t(`rep.type.${current.key}`) }) : t("rep.form")}
               className={mapped ? "xl:col-span-3" : "xl:col-span-5"}>
          {!loaded ? (
            // report types not loaded yet: never conclude "no right" from an empty list
            <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />)}</div>
          ) : (
            <form onSubmit={generate} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs" htmlFor="rep-title">{t("rep.f.title")}</Label>
                  <Input id="rep-title" value={title} onChange={(e) => setTitle(e.target.value)}
                         placeholder={current ? t(`rep.type.${current.key}`) : ""} maxLength={160} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t("rep.f.period")}</Label>
                  <Select value={period} onValueChange={(v) => setPeriod(v as typeof period)}>
                    <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PERIODS.map((p) => <SelectItem key={p} value={p}>{t(`rep.period.${p}`)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {period === "custom" && (
                  <>
                    <div className="space-y-1">
                      <Label className="text-xs" htmlFor="rep-from-d">{t("rep.f.dateFrom")}</Label>
                      <Input id="rep-from-d" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs" htmlFor="rep-to-d">{t("rep.f.dateTo")}</Label>
                      <Input id="rep-to-d" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                    </div>
                  </>
                )}
              </div>

              {current && current.types.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">{t("rep.f.types")}</Label>
                    <span className="text-xs text-muted-foreground">
                      {picked.length ? t("rep.f.typesN", { n: picked.length }) : t("rep.f.typesAll")}
                    </span>
                  </div>
                  <div className="flex max-h-40 flex-wrap gap-1.5 overflow-auto">
                    {current.types.filter((o) => offered(o.value)).map((o) => {
                      const on = picked.includes(o.value)
                      return (
                        <button key={o.value} type="button" onClick={() => setPicked((l) => toggle(l, o.value))}
                                aria-pressed={on}
                                className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition",
                                  on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted",
                                  !on && !o.count && "text-muted-foreground")}>
                          {typeLabel(current.key, o.value)}
                          <span className={cn("tabular-nums", on ? "opacity-80" : "text-muted-foreground")}>{o.count ?? 0}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {current && current.statuses.length > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("rep.f.statuses")}</Label>
                  <div className="flex flex-wrap gap-3">
                    {current.statuses.map((s) => (
                      <label key={s} className="inline-flex items-center gap-1.5 text-sm">
                        <Checkbox checked={statuses.includes(s)} onCheckedChange={() => setStatuses((l) => toggle(l, s))} />
                        {t(`rep.status.${s}`)}
                      </label>
                    ))}
                    <span className="text-xs text-muted-foreground self-center">{statuses.length ? "" : t("rep.f.statusesAll")}</span>
                  </div>
                </div>
              )}

              {current?.supports_path && (
                <fieldset className="space-y-2 rounded-lg border border-border p-3">
                  <legend className="flex items-center gap-1.5 px-1 text-xs font-medium">
                    <Route className="h-3.5 w-3.5" /> {t("rep.f.path")}
                  </legend>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup">
                    {(["none", "section", "route"] as PathMode[]).map((m) => (
                      <button key={m} type="button" role="radio" aria-checked={pathMode === m}
                              onClick={() => setPathMode(m)}
                              className={cn("rounded-md border px-2.5 py-1 text-xs",
                                pathMode === m ? "border-primary bg-primary/10 font-medium text-primary" : "border-border hover:bg-muted")}>
                        {t(`rep.path.${m}`)}
                      </button>
                    ))}
                  </div>
                  {pathMode === "section" && (
                    <RouteSectionSelect sections={sections} value={sectionId} onPick={(s) => setSectionId(s?.id ?? null)} />
                  )}
                  {pathMode === "route" && (
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto_1fr] md:items-end">
                      <PlaceAutocomplete id="rep-from" label={t("hist.route.from")} value={from} onChange={setFrom}
                                         placeholder={t("hist.route.fromPh")} withMyPosition />
                      <Button type="button" variant="ghost" size="icon" className="h-9 w-9 justify-self-center"
                              title={t("rt.swap")} aria-label={t("rt.swap")} onClick={() => { setFrom(to); setTo(from) }}>
                        <ArrowLeftRight className="h-4 w-4" />
                      </Button>
                      <PlaceAutocomplete id="rep-to" label={t("hist.route.to")} value={to} onChange={setTo}
                                         placeholder={t("hist.route.toPh")} />
                    </div>
                  )}
                  {pathMode !== "none" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Label className="text-xs" htmlFor="rep-corridor">{t("rep.f.corridor")}</Label>
                      <Input id="rep-corridor" type="number" min={5} max={5000} step={5} value={corridor}
                             onChange={(e) => setCorridor(e.target.value)} className="h-8 w-24" />
                      <span className="text-xs text-muted-foreground">{t("rep.f.corridorHint")}</span>
                    </div>
                  )}
                </fieldset>
              )}

              {current && current.key !== "collision" && options && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">{t("rep.f.zone")}</Label>
                    <Select value={zoneId} onValueChange={setZoneId}>
                      <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>{t("rep.f.anyZone")}</SelectItem>
                        {options.zones.map((z) => <SelectItem key={z.id} value={String(z.id)}>{z.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  {current.supports_town && (
                    <div className="space-y-1">
                      <Label className="text-xs">{t("rep.f.town")}</Label>
                      <Select value={town} onValueChange={setTown}>
                        <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>{t("rep.f.anyTown")}</SelectItem>
                          {options.towns.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4">
                {(kind === "hazards" || kind === "community") && (
                  <label className="inline-flex items-center gap-1.5 text-sm">
                    <Checkbox checked={images} onCheckedChange={(v) => setImages(v === true)} />
                    {t("rep.f.images")}
                  </label>
                )}
                <div className="flex items-center gap-2">
                  <Label className="text-xs">{t("rep.f.language")}</Label>
                  <Select value={language} onValueChange={setLanguage}>
                    <SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="fr">Français</SelectItem>
                      <SelectItem value="es">Español</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {(kind === "hazards" || kind === "community") && (
                <p className="text-xs text-muted-foreground">{t("rep.imagesNote")}</p>
              )}

              {formErr && <p className="text-sm text-destructive">{formErr}</p>}
              <div className="flex justify-end">
                <Button type="submit" disabled={busy || !current?.allowed} className="gap-2">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileBarChart className="h-4 w-4" />}
                  {busy ? t("rep.generating") : t("rep.generate")}
                </Button>
              </div>
            </form>
          )}
        </Panel>

        {/* What the PDF will draw — beside the form on wide screens, under it below */}
        {mapped && <Panel className="xl:col-span-2" bodyClassName="flex flex-col"
               title={<span className="inline-flex items-center gap-2">
                          {t("rep.pv.title")}
                          {previewBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" aria-hidden="true" />}
                        </span>}>
            <div className="relative h-80 min-h-80 overflow-hidden rounded-lg border border-border bg-muted/40 xl:h-auto xl:flex-1">
              {preview?.has_map ? (
                <ReportPreviewMap preview={preview} labels={{ start: t("rep.pv.start"), end: t("rep.pv.end") }} />
              ) : (
                <EmptyState>
                  {previewErr ? <span className="px-6 text-destructive">{previewErr}</span>
                    : "missing" in filters ? <span className="px-6">{t(filters.missing)}</span>
                    : preview ? <span className="px-6">{t("rep.pv.empty")}</span>
                    : <Loader2 className="h-5 w-5 animate-spin" />}
                </EmptyState>
              )}
            </div>
            {preview ? (
              <div className="mt-3 space-y-2" aria-live="polite">
                <p className="text-sm text-foreground">
                  <span className="font-semibold tabular-nums">{t("rep.pv.items", { n: preview.items })}</span>
                  {preview.has_map && <span className="text-muted-foreground tabular-nums"> · {t("rep.pv.shown", { n: preview.shown })}</span>}
                </p>
                {(preview.path || preview.zone) && (
                  <p className="text-xs text-muted-foreground">
                    {[preview.path && t("rep.pv.path", { name: preview.path.name, km: preview.path.length_km, m: Math.round(preview.path.corridor_m) }),
                      preview.zone && t("rep.pv.zone", { name: preview.zone.name })].filter(Boolean).join(" — ")}
                  </p>
                )}
                {preview.legend.length > 0 && (
                  <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {preview.legend.map((l) => (
                      <li key={l.key} className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: l.colour }} />
                        {l.label} <span className="tabular-nums text-foreground">{l.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {preview.located > preview.shown && (
                  <p className="text-xs text-muted-foreground">{t("rep.pv.capped", { n: preview.shown, total: preview.located })}</p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">{t("rep.pv.hint")}</p>
            )}
        </Panel>}
      </div>
      )}

      {/* History */}
      <Panel title={t("rep.history", { n: historyLoading && !historyTotal ? "…" : historyTotal })} className="mt-4" bodyClassName="pb-0"
             actions={canDelete && historyTotal > 0 ? (
               <Button size="sm" variant="ghost" className="h-7 gap-1.5 text-destructive hover:text-destructive"
                       onClick={() => setClearOpen(true)}>
                 <Trash2 className="h-3.5 w-3.5" /> {t("rep.clearAll")}
               </Button>
             ) : undefined}>
        {historyLoading && history.length === 0 ? (
          <EmptyState><Loader2 className="h-5 w-5 animate-spin" /></EmptyState>
        ) : history.length === 0 ? (
          <EmptyState>{t("rep.historyEmpty")}</EmptyState>
        ) : (
          <div className="-mx-4 overflow-x-auto">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-y border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">{t("rep.col.report")}</th>
                  <th className="px-2 py-2 font-medium">{t("rep.col.filters")}</th>
                  <th className="px-2 py-2 text-right font-medium">{t("rep.col.items")}</th>
                  <th className="px-2 py-2 text-right font-medium">{t("rep.col.pages")}</th>
                  <th className="px-2 py-2 font-medium">{t("rep.col.created")}</th>
                  <th className="px-4 py-2 text-right font-medium">{t("rep.col.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => {
                  const Icon = ICONS[r.report_type] ?? FileText
                  return (
                    <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/40">
                      <td className="px-4 py-2">
                        <p className="flex items-center gap-1.5 font-medium text-foreground">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />{r.title}
                        </p>
                        <p className="text-xs text-muted-foreground">{t(`rep.type.${r.report_type}`)}</p>
                      </td>
                      <td className="max-w-[22rem] px-2 py-2 text-xs text-muted-foreground">{describe(r)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{r.summary?.items ?? "—"}</td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {r.page_count ?? "—"}
                        {r.size_bytes ? <span className="block text-xs text-muted-foreground">{(r.size_bytes / 1024).toFixed(0)} KB</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-xs text-muted-foreground">
                        {when(r.created_at)}
                        {r.created_by && <span className="block">{r.created_by}</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right">
                        <Button size="sm" variant="outline" className="h-7 gap-1"
                                onClick={() => downloadPdf(r).catch((e) => toast.error(String(e?.message ?? e)))}
                                disabled={r.status !== "ready"}>
                          <Download className="h-3.5 w-3.5" /> PDF
                        </Button>
                        {canDelete && (
                          <Button size="sm" variant="ghost" className="ml-1 h-7 w-7 p-0 text-destructive"
                                  title={t("rep.delete")} aria-label={t("rep.delete")} onClick={() => remove(r)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {historyTotal > PAGE_SIZES[0] && (
          <TablePagination className="-mx-4" page={page} pageSize={pageSize} total={historyTotal} pageSizes={PAGE_SIZES}
                           onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1) }} />
        )}
      </Panel>

      <AlertDialog open={clearOpen} onOpenChange={(o) => { if (!o && !clearing) setClearOpen(false) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("rep.confirmClear.title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("rep.confirmClear", { n: historyTotal })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearing}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction disabled={clearing} className="bg-destructive text-white hover:bg-destructive/90"
                               onClick={(e) => { e.preventDefault(); void clearAll() }}>
              {clearing && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("rep.clearAll")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => { if (!o && !deleting) setToDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("rep.delete")}</AlertDialogTitle>
            <AlertDialogDescription>{toDelete ? t("rep.confirmDelete", { title: toDelete.title }) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} className="bg-destructive text-white hover:bg-destructive/90"
                               onClick={(e) => { e.preventDefault(); void confirmRemove() }}>
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
