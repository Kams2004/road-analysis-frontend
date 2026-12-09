"use client"

/**
 * Validations (Module 6, RRAP-06-005…06-018): review queue with four tabs —
 * Pending review, Location review, Validated, Rejected — server-side filters and
 * pagination, and a side panel with the evidence, location, cluster preview,
 * history and the Accept / Correct / Reject / Reopen actions.
 */
import { DEGRADED_ROAD_COLOR, filterKinds, kindFilter, kindOf as hazardKind } from "@/lib/hazard-kind"
import { useCallback, useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import {
  AlertTriangle, CheckCircle, ChevronRight, Clock, Edit2, Eye, Layers, Loader2, MapPin, Plus, RotateCcw,
  Video, XCircle,
} from "lucide-react"
import { Sidebar } from "@/components/sidebar"
import { Topbar } from "@/components/topbar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { LightboxTrigger } from "@/components/image-lightbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { VideoPlayer } from "@/components/video-player"
import { useAuth } from "@/components/auth-provider"
import { RequirePermission } from "@/components/require-permission"
import { LocationReview } from "@/components/location-review"
import {
  ConfidenceBar, EvidenceFrame, HistoryTimeline, Info, LocationBadge, SortHead, StatusBadge, Thumb, useM6Labels,
} from "@/components/m6-shared"
import { PageHeader } from "@/components/page-header"
import { SettingsLinkButton } from "@/components/settings-index"
import { StatCard, type Tone } from "@/components/stat-card"
import { StatusBadge as Pill, toneForStatus, type BadgeTone } from "@/components/status-badge"
import { DataCard, DataToolbar, TOOLBAR_SELECT } from "@/components/data-toolbar"
import { TablePagination } from "@/components/table-pagination"
import { cn } from "@/lib/utils"
import { errorText } from "@/lib/auth-api"
import {
  cachedRejectionReasons, createRejectionReason, fetchRejectionReasons, resolveMinioUrl, REJECTION_KINDS, type RejectionKind, type RejectionReason,
} from "@/lib/api"
import {
  DETECTION_TYPES, FINAL_STATUSES, SUBTYPES,
  acceptDetection, correctDetection, getDetection, getQueue, listRejected, rejectDetection, reopenDetection,
  type DetectionDetail, type M6Detection,
} from "@/lib/module6-api"
import { AiBadges, AiReasonBadge, VerifierScore } from "@/components/ai-badges"
import { AiDetailsBadges, AiDisclosure, AiReasoningPanel } from "@/components/ai-reasoning"
import { SignPicker } from "@/components/sign-picker"
import { KIND_BADGE, kindOf } from "@/components/settings/hazards/rejection-reasons"

const PAGE_SIZE = 20
/** Background refresh while the tab is visible (other validators' decisions). */
const LIVE_MS = 30_000
/** A row someone else decided since it was loaded: shown greyed, in place, until the next real reload. */
interface GoneRow { status: string; by: string | null; at: string | null }
/** "Validated" tab: accepted as detected or after a correction. */
const VALIDATED_STATUSES = "validated,corrected"
type Tab = "pending" | "location" | "validated" | "rejected"

interface Filters {
  search: string
  type: string
  minConf: string
  dateFrom: string
  dateTo: string
  country: string
  city: string
  reason: string
  source: string
  reviewer: string
  /** all | audit (AI decisions to audit) | auto_accept | auto_reject | review */
  ai: string
}
const EMPTY: Filters = { search: "", type: "all", minConf: "all", dateFrom: "", dateTo: "", country: "", city: "", reason: "all", source: "all", reviewer: "", ai: "all" }

/** Review status → pill colour (M6 statuses not covered by toneForStatus). */
const M6_TONE: Record<string, BadgeTone> = {
  location_pending: "amber", corrected: "blue", resolved: "slate",
}
const m6Tone = (s: string | null | undefined): BadgeTone => (s && M6_TONE[s]) || toneForStatus(s)

function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value)
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id) }, [value, ms])
  return v
}

export default function ValidationsPage() {
  const L = useM6Labels()
  const { t } = L
  const { can } = useAuth()
  const canEdit = can("validations", "edit")

  const [tab, setTab] = useState<Tab>("pending")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZE)
  const [sort, setSort] = useState("-created_at")
  const [filters, setFilters] = useState<Filters>(EMPTY)
  const debounced = useDebounced(filters)
  const [items, setItems] = useState<M6Detection[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  // Background refresh: `tick` moves every LIVE_MS while the tab is visible (and on coming back to it).
  const [tick, setTick] = useState(0)
  const [gone, setGone] = useState<Record<string, GoneRow>>({})
  const [newCount, setNewCount] = useState(0)
  const itemsRef = useRef<M6Detection[]>([])
  const loadingRef = useRef(true)
  const [counts, setCounts] = useState<Record<Tab, number | null>>({ pending: null, location: null, validated: null, rejected: null })
  const [reasons, setReasons] = useState<RejectionReason[]>([])
  const [selected, setSelected] = useState<M6Detection | null>(null)
  const [initialMode, setInitialMode] = useState<Mode>("idle")
  // After a decision: open the next pending item (remembered per browser) and say so in the panel.
  const [autoNext, setAutoNextState] = useState(true)
  const [notice, setNotice] = useState<{ msg: string; remaining: number } | null>(null)
  useEffect(() => {
    try { setAutoNextState(localStorage.getItem(AUTO_NEXT_KEY) !== "0") } catch { /* storage blocked */ }
  }, [])
  const setAutoNext = (v: boolean) => {
    setAutoNextState(v)
    try { localStorage.setItem(AUTO_NEXT_KEY, v ? "1" : "0") } catch { /* storage blocked */ }
  }

  const setF = (k: keyof Filters, v: string) => { setFilters((f) => ({ ...f, [k]: v })); setPage(1) }
  const refresh = useCallback(() => setReload((n) => n + 1), [])

  useEffect(() => { fetchRejectionReasons().then(setReasons).catch(() => setReasons([])) }, [])
  const reasonLabel = (code: string | null) => (code ? L.tl(`rej.code.${code}`, reasons.find((r) => r.code === code)?.label ?? code) : "—")

  // Tab counters.
  useEffect(() => {
    Promise.allSettled([
      getQueue({ status: "pending", limit: 1 }),
      getQueue({ status: "location_pending", limit: 1 }),
      listRejected({ limit: 1 }),
      getQueue({ status: VALIDATED_STATUSES, limit: 1 }),
    ]).then(([p, l, r, v]) => setCounts({
      pending: p.status === "fulfilled" ? p.value.total : null,
      location: l.status === "fulfilled" ? l.value.total : null,
      validated: v.status === "fulfilled" ? v.value.total : null,
      rejected: r.status === "fulfilled" ? r.value.total : null,
    }))
  }, [reload, tick])

  // List (the same request serves the normal load and the silent background refresh).
  const fetchList = useCallback(() => {
    const f = debounced
    const kind = kindFilter(f.type)                          // "degraded road" = potholes of that subtype
    const common = {
      type: kind.type ?? "all",
      date_from: f.dateFrom || undefined,
      date_to: f.dateTo || undefined,
      skip: (page - 1) * pageSize,
      limit: pageSize,
    }
    const req = tab === "rejected"
      ? listRejected({ ...common, reason_code: f.reason, rejection_source: f.source, reviewer: f.reviewer.trim() || undefined })
      : tab === "validated"
      ? getQueue({
          ...common,
          subtype: kind.subtype,
          status: VALIDATED_STATUSES,
          reviewer: f.reviewer.trim() || undefined,
          country: f.country.trim() || undefined,
          city: f.city.trim() || undefined,
          search: f.search.trim() || undefined,
          sort,
        })
      : getQueue({
          ...common,
          subtype: kind.subtype,
          status: tab === "pending" ? "pending" : "location_pending",
          min_confidence: f.minConf === "all" ? undefined : Number(f.minConf),
          audit_sample: f.ai === "audit" ? true : undefined,
          ai_decision: f.ai === "all" || f.ai === "audit" ? undefined : f.ai,
          country: f.country.trim() || undefined,
          city: f.city.trim() || undefined,
          search: f.search.trim() || undefined,
          sort,
        })
    return req
  }, [tab, page, pageSize, sort, debounced]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true
    setLoading(true)
    loadingRef.current = true
    setError(null)
    fetchList()
      .then((r) => { if (alive) { setItems(r.items); setTotal(r.total); setGone({}); setNewCount(0) } })
      .catch((err) => { if (alive) { setError(errorText(t, err, "m6")); setItems([]); setTotal(0) } })
      .finally(() => { if (alive) { setLoading(false); loadingRef.current = false } })
    return () => { alive = false }
  }, [fetchList, reload]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { itemsRef.current = items }, [items])

  // Live: tick every LIVE_MS while the tab is visible, and at once when coming back to it.
  useEffect(() => {
    const bump = () => { if (document.visibilityState === "visible") setTick((n) => n + 1) }
    const iv = setInterval(bump, LIVE_MS)
    document.addEventListener("visibilitychange", bump)
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", bump) }
  }, [])

  // Silent refresh: no spinner, nothing moves. Rows still in the list are updated in place; rows
  // that left it (decided by someone else) stay greyed with who decided; new rows are only counted.
  useEffect(() => {
    if (!tick || loadingRef.current) return
    let alive = true
    fetchList().then(async (r) => {
      if (!alive) return
      const fresh = new Map(r.items.map((x) => [x.id, x]))
      const shown = itemsRef.current
      const shownIds = new Set(shown.map((x) => x.id))
      setItems((cur) => cur.map((x) => fresh.get(x.id) ?? x))
      setTotal(r.total)
      setNewCount(r.items.filter((x) => !shownIds.has(x.id)).length)
      const left = shown.filter((x) => !fresh.has(x.id)).map((x) => x.id)
      const unknown = left.filter((id) => !(id in gone)).slice(0, 10)
      const looked = await Promise.allSettled(unknown.map((id) => getDetection(id)))
      if (!alive) return
      setGone((g) => {
        const next = { ...g }
        looked.forEach((res, i) => {
          if (res.status === "fulfilled") {
            const v = res.value
            next[unknown[i]] = { status: v.review_status, by: v.reviewed_by ?? null, at: v.reviewed_at ?? null }
          } else {
            next[unknown[i]] = { status: "deleted", by: null, at: null }
          }
        })
        return next
      })
    }).catch(() => { /* background refresh: try again at the next tick */ })
    return () => { alive = false }
  }, [tick]) // eslint-disable-line react-hooks/exhaustive-deps

  /** "by Alex · 02/11 10:42" for a row someone else decided (system when no reviewer). */
  const goneText = (g: GoneRow) => g.status === "deleted" ? t("m6.live.deleted")
    : g.status === "pending" || g.status === "location_pending" ? t("m6.live.reopened")
    : t("m6.live.decidedBy", { who: g.by ?? t("m6.hist.system"), at: g.at ? L.fmtShort(g.at) : "—" })

  const open = (d: M6Detection, mode: Mode = "idle") => { setNotice(null); setInitialMode(mode); setSelected(d) }

  /** After a decision: refresh, then either close the panel or move on to the next item of the
   *  page — with a banner saying the decision was saved and this is another detection. */
  const afterDecision = (id: string, msg: string) => {
    const idx = items.findIndex((x) => x.id === id)
    const next = autoNext ? (items.slice(idx + 1).find((x) => x.id !== id) ?? null) : null
    setNotice(next ? { msg, remaining: Math.max(0, total - 1) } : null)
    setSelected(next)
    setInitialMode("idle")
    refresh()
  }

  const quickAccept = async (d: M6Detection) => {
    try {
      await acceptDetection(d.id, {})
      toast.success(t("m6.toast.accepted"))
      refresh()
    } catch (err) {
      toast.error(errorText(t, err, "m6"))
    }
  }

  const tabs: { key: Tab; label: string; Icon: typeof Clock; tone: Tone }[] = [
    { key: "pending", label: t("m6.tab.pending"), Icon: Clock, tone: "orange" },
    { key: "location", label: t("m6.tab.location"), Icon: MapPin, tone: "blue" },
    { key: "validated", label: t("m6.tab.validated"), Icon: CheckCircle, tone: "green" },
    { key: "rejected", label: t("m6.tab.rejected"), Icon: XCircle, tone: "red" },
  ]

  const isQueue = tab === "pending" || tab === "location"
  const isValidated = tab === "validated"
  const colCount = tab === "rejected" ? 7 : 8
  // Validated list: latest decisions first (to undo a recent mistake); the queues: newest detections.
  const switchTab = (key: Tab) => {
    setTab(key)
    setPage(1)
    setSort((s) => (key === "validated" ? "-reviewed_at" : s === "-reviewed_at" ? "-created_at" : s))
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="lg:pl-64">
        <Topbar />
        <RequirePermission module="validations">
          <div className="px-4 py-6 sm:px-6 lg:px-8">
            <PageHeader title={t("pmap.val.title")} description={t("m6.val.subtitle")} actions={<SettingsLinkButton anchor="validation" />} />

            {/* Counters (also act as tab switches) */}
            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {tabs.map(({ key, label, Icon, tone }) => (
                <StatCard key={key} icon={Icon} tone={tone} value={counts[key] ?? "—"} label={label}
                  onClick={() => switchTab(key)}
                  className={cn(tab === key && "border-primary/60 ring-1 ring-primary/30")} />
              ))}
            </div>

            <DataCard>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 pt-3 pb-2">
                <Tabs value={tab} onValueChange={(v) => switchTab(v as Tab)}>
                  <TabsList className="h-auto flex-wrap">
                    {tabs.map(({ key, label }) => (
                      <TabsTrigger key={key} value={key} className="gap-2 text-sm">
                        {label}
                        {counts[key] != null && <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{counts[key]}</Badge>}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                <p className="text-xs text-muted-foreground">{t(`m6.tab.${tab}Hint`)}</p>
                {(newCount > 0 || Object.keys(gone).length > 0) && (
                  <button type="button" onClick={refresh}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10">
                    <RotateCcw className="h-3 w-3" />
                    {newCount > 0 ? t("m6.live.newRows", { n: newCount }) : t("m6.live.refreshList")}
                  </button>
                )}
              </div>

              {/* Filters */}
              <DataToolbar
                search={filters.search}
                onSearch={isQueue || isValidated ? (v) => setF("search", v) : undefined}
                placeholder={t("m6.filter.searchDetections")}
                actions={
                  <Button variant="ghost" size="sm" className="h-9" onClick={() => { setFilters(EMPTY); setPage(1) }}>
                    <RotateCcw className="h-3.5 w-3.5" />{t("m6.filter.reset")}
                  </Button>
                }
              >
                <Select value={filters.type} onValueChange={(v) => setF("type", v)}>
                  <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("m6.filter.type")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("pmap.val.allTypes")}</SelectItem>
                    {filterKinds(DETECTION_TYPES).map((ty) => <SelectItem key={ty} value={ty}>{L.typeLabel(ty)}</SelectItem>)}
                  </SelectContent>
                </Select>
                {isQueue ? (
                  <>
                    <Select value={filters.minConf} onValueChange={(v) => setF("minConf", v)}>
                      <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("m6.filter.minConfidence")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("m6.filter.anyConfidence")}</SelectItem>
                        {["0.3", "0.5", "0.7", "0.9"].map((c) => (
                          <SelectItem key={c} value={c}>{t("m6.filter.confAtLeast", { n: Math.round(Number(c) * 100) })}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={filters.ai} onValueChange={(v) => setF("ai", v)}>
                      <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("ai.filter.label")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("ai.filter.any")}</SelectItem>
                        <SelectItem value="audit">{t("ai.filter.audit")}</SelectItem>
                        <SelectItem value="auto_accept">{t("ai.filter.auto_accept")}</SelectItem>
                        <SelectItem value="auto_reject">{t("ai.filter.auto_reject")}</SelectItem>
                        <SelectItem value="review">{t("ai.filter.review")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={sort} onValueChange={(v) => { setSort(v); setPage(1) }}>
                      <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("m6.filter.sort")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="-created_at">{t("m6.sort.newest")}</SelectItem>
                        <SelectItem value="created_at">{t("m6.sort.oldest")}</SelectItem>
                        <SelectItem value="-confidence">{t("m6.sort.confDesc")}</SelectItem>
                        <SelectItem value="confidence">{t("m6.sort.confAsc")}</SelectItem>
                        <SelectItem value="-verifier_score">{t("ai.sort.verifierDesc")}</SelectItem>
                        <SelectItem value="-captured_at">{t("m6.sort.captured")}</SelectItem>
                        <SelectItem value="type">{t("m6.sort.type")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input className="h-9 w-full sm:w-32" placeholder={t("m6.filter.country")} value={filters.country} onChange={(e) => setF("country", e.target.value)} aria-label={t("m6.filter.country")} />
                    <Input className="h-9 w-full sm:w-32" placeholder={t("m6.filter.city")} value={filters.city} onChange={(e) => setF("city", e.target.value)} aria-label={t("m6.filter.city")} />
                  </>
                ) : isValidated ? (
                  <>
                    <Select value={sort} onValueChange={(v) => { setSort(v); setPage(1) }}>
                      <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("m6.filter.sort")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="-reviewed_at">{t("m6.sort.lastValidated")}</SelectItem>
                        <SelectItem value="-created_at">{t("m6.sort.newest")}</SelectItem>
                        <SelectItem value="-confidence">{t("m6.sort.confDesc")}</SelectItem>
                        <SelectItem value="confidence">{t("m6.sort.confAsc")}</SelectItem>
                        <SelectItem value="type">{t("m6.sort.type")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input className="h-9 w-full sm:w-40" placeholder={t("m6.filter.validatedBy")} value={filters.reviewer} onChange={(e) => setF("reviewer", e.target.value)} aria-label={t("m6.filter.validatedBy")} />
                    <Input className="h-9 w-full sm:w-32" placeholder={t("m6.filter.country")} value={filters.country} onChange={(e) => setF("country", e.target.value)} aria-label={t("m6.filter.country")} />
                    <Input className="h-9 w-full sm:w-32" placeholder={t("m6.filter.city")} value={filters.city} onChange={(e) => setF("city", e.target.value)} aria-label={t("m6.filter.city")} />
                  </>
                ) : (
                  <>
                    <Select value={filters.reason} onValueChange={(v) => setF("reason", v)}>
                      <SelectTrigger className="h-9 w-full sm:w-44" aria-label={t("m6.filter.reason")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("m6.filter.anyReason")}</SelectItem>
                        {Array.from(new Map(reasons.map((r) => [r.code, r])).values()).map((r) => (
                          <SelectItem key={r.code} value={r.code}>{r.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={filters.source} onValueChange={(v) => setF("source", v)}>
                      <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("m6.filter.source")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("m6.filter.anySource")}</SelectItem>
                        <SelectItem value="human">{t("m6.rej.human")}</SelectItem>
                        <SelectItem value="auto">{t("m6.rej.auto")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input className="h-9 w-full sm:w-40" placeholder={t("m6.filter.reviewer")} value={filters.reviewer} onChange={(e) => setF("reviewer", e.target.value)} aria-label={t("m6.filter.reviewer")} />
                  </>
                )}
                {/* the period stays on one line: "Du … Au …" never split across two rows */}
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="v-from" className="shrink-0 text-xs text-muted-foreground">{t("m6.filter.from")}</Label>
                  <Input id="v-from" type="date" className="h-9 w-36" value={filters.dateFrom} onChange={(e) => setF("dateFrom", e.target.value)} />
                  <Label htmlFor="v-to" className="ml-1 shrink-0 text-xs text-muted-foreground">{t("m6.filter.to")}</Label>
                  <Input id="v-to" type="date" className="h-9 w-36" value={filters.dateTo} onChange={(e) => setF("dateTo", e.target.value)} />
                </div>
              </DataToolbar>

              {error && <p className="px-4 pt-3 text-sm text-destructive">{error}</p>}

              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-14 pl-4">{t("pmap.val.thFrame")}</TableHead>
                    {isQueue
                      ? <SortHead label={t("pmap.val.thType")} k="type" sort={sort} onSort={(s) => { setSort(s); setPage(1) }} />
                      : <TableHead>{t("pmap.val.thType")}</TableHead>}
                    {isQueue
                      ? <SortHead label={t("pmap.val.thConfidence")} k="confidence" sort={sort} onSort={(s) => { setSort(s); setPage(1) }} />
                      : <TableHead>{t("pmap.val.thConfidence")}</TableHead>}
                    <TableHead className="hidden md:table-cell">{t("pmap.val.thLocation")}</TableHead>
                    {isQueue ? (
                      <>
                        <TableHead className="hidden lg:table-cell">{t("m6.col.cluster")}</TableHead>
                        <SortHead className="hidden xl:table-cell" label={t("m6.col.detectedAt")} k="created_at" sort={sort} onSort={(s) => { setSort(s); setPage(1) }} />
                      </>
                    ) : isValidated ? (
                      <>
                        <TableHead className="hidden lg:table-cell">{t("m6.col.hazard")}</TableHead>
                        <SortHead label={t("m6.col.validatedBy")} k="reviewed_at" sort={sort} onSort={(s) => { setSort(s); setPage(1) }} />
                      </>
                    ) : (
                      <>
                        <TableHead>{t("m6.col.reason")}</TableHead>
                        <TableHead className="hidden lg:table-cell">{t("m6.col.rejectedBy")}</TableHead>
                      </>
                    )}
                    {(isQueue || isValidated) && <TableHead>{t("common.status")}</TableHead>}
                    <TableHead className="pr-4 text-right">{t("common.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && (
                    <TableRow><TableCell colSpan={colCount} className="h-28 text-center text-muted-foreground">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </TableCell></TableRow>
                  )}
                  {!loading && items.map((d) => {
                    const g = gone[d.id]
                    return (
                    <TableRow key={d.id} className={cn("h-11 cursor-pointer", selected?.id === d.id && "bg-muted/40", g && "opacity-55")}
                      title={g ? goneText(g) : undefined} onClick={() => open(d)}>
                      <TableCell className="py-1.5 pl-4"><Thumb url={d.crop_url ?? d.image_url} className="h-7 w-10" /></TableCell>
                      {/* badges wrap inside the cell (table cells do not wrap by default: they spilled over the next column) */}
                      <TableCell className="min-w-[13rem] max-w-[22rem] whitespace-normal py-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium" style={hazardKind(d.type, d.subtype) !== d.type ? { color: DEGRADED_ROAD_COLOR } : undefined}>
                            {L.hazardLabel(d.type, d.subtype)}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">{d.id.slice(0, 8)}</span>
                        </div>
                        {d.subtype && hazardKind(d.type, d.subtype) === d.type && <div className="text-xs text-muted-foreground">{L.subtypeLabel(d.type, d.subtype)}</div>}
                        <AiBadges d={d} className="mt-0.5" />
                        <AiDetailsBadges d={d} hideSubtype className="mt-0.5" />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <ConfidenceBar value={d.confidence} />
                        <VerifierScore value={d.verifier_score} />
                      </TableCell>
                      <TableCell className="hidden py-1.5 md:table-cell">
                        <div className="flex items-center gap-2">
                          <span className="max-w-[200px] truncate">{d.location_name ?? ([d.city, d.country].filter(Boolean).join(", ") || "—")}</span>
                          <LocationBadge status={d.location_status} />
                        </div>
                      </TableCell>
                      {isQueue ? (
                        <>
                          <TableCell className="hidden py-1.5 lg:table-cell"><ClusterHintText d={d} /></TableCell>
                          <TableCell className="hidden py-1.5 text-xs text-muted-foreground xl:table-cell">{L.fmtShort(d.recorded_at ?? d.captured_at ?? d.created_at)}</TableCell>
                        </>
                      ) : isValidated ? (
                        <>
                          <TableCell className="hidden py-1.5 lg:table-cell"><ClusterHintText d={d} /></TableCell>
                          <TableCell className="py-1.5">
                            <span className="max-w-[180px] truncate">{d.reviewed_by ?? (d.ai_decision === "auto_accept" ? t("m6.hist.system") : "—")}</span>
                            <div className="text-xs text-muted-foreground">{L.fmtShort(d.reviewed_at ?? d.created_at)}</div>
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="py-1.5">
                            <div className="flex items-center gap-1.5">
                              <span className="max-w-[180px] truncate">{reasonLabel(d.rejection_code)}</span>
                              {d.rejection_source && (
                                <Badge variant="outline" className="text-[10px]">{t(`m6.rej.${d.rejection_source}`)}</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="hidden py-1.5 lg:table-cell">
                            {d.rejection_source === "auto" ? t("m6.hist.system") : (d.reviewed_by ?? "—")}
                            <div className="text-xs text-muted-foreground">{L.fmtShort(d.reviewed_at)}</div>
                          </TableCell>
                        </>
                      )}
                      {(isQueue || isValidated) && (
                        <TableCell className="py-1.5">
                          {g ? (
                            <div>
                              <Pill tone={m6Tone(g.status)}>{g.status === "deleted" ? t("m6.live.deleted") : L.statusLabel(g.status)}</Pill>
                              <div className="mt-0.5 max-w-[160px] truncate text-[11px] text-muted-foreground">{goneText(g)}</div>
                            </div>
                          ) : <Pill tone={m6Tone(d.review_status)}>{L.statusLabel(d.review_status)}</Pill>}
                        </TableCell>
                      )}
                      <TableCell className="py-1.5 pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" title={t("pmap.val.view")} aria-label={t("pmap.val.view")} onClick={() => open(d)}>
                            <Eye className="h-4 w-4" />
                          </Button>
                          {tab === "pending" && canEdit && d.review_status === "pending" && !g && (
                            <>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-success hover:bg-success/10"
                                title={t("m6.act.accept")} aria-label={t("m6.act.accept")} onClick={() => quickAccept(d)}>
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                title={t("m6.act.reject")} aria-label={t("m6.act.reject")} onClick={() => open(d, "reject")}>
                                <XCircle className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {tab === "location" && canEdit && !g && (
                            <Button variant="ghost" size="icon" className="h-8 w-8" title={t("m6.act.fixLocation")} aria-label={t("m6.act.fixLocation")} onClick={() => open(d)}>
                              <MapPin className="h-4 w-4" />
                            </Button>
                          )}
                          {(tab === "rejected" || tab === "validated") && can("validations", "delete") && !g && (
                            <Button variant="ghost" size="icon" className="h-8 w-8" title={t("m6.act.reopen")} aria-label={t("m6.act.reopen")} onClick={() => open(d, "reopen")}>
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                    )
                  })}
                  {!loading && !items.length && (
                    <TableRow>
                      <TableCell colSpan={colCount} className="h-28 text-center">
                        <AlertTriangle className="mx-auto h-7 w-7 text-muted-foreground/40" />
                        <p className="mt-2 text-sm text-muted-foreground">{t(`m6.empty.${tab}`)}</p>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              <TablePagination
                page={page}
                pageSize={pageSize}
                total={total}
                onPageChange={setPage}
                onPageSizeChange={(n) => { setPageSize(n); setPage(1) }}
              />
            </DataCard>
          </div>
        </RequirePermission>
      </main>

      <Sheet open={!!selected} onOpenChange={(o) => { if (!o) setSelected(null) }}>
        {/* Large screens: a wide panel in two columns (the picture and the clip | the decision), each
            scrolling on its own, so the decision is taken beside the evidence. Below: one column. */}
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-2xl lg:max-w-[min(96vw,84rem)] lg:overflow-hidden">
          {selected && (
            <DetectionPanel
              key={selected.id}
              item={selected}
              initialMode={initialMode}
              reasonLabel={reasonLabel}
              onDecided={(msg) => afterDecision(selected.id, msg)}
              notice={notice}
              autoNext={autoNext}
              onAutoNext={setAutoNext}
              onChanged={refresh}
              tick={tick}
              onReasonAdded={(r) => setReasons((xs) => [...xs, r])}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function ClusterHintText({ d }: { d: M6Detection }) {
  const { t } = useM6Labels()
  if (d.location_status !== "confirmed") return <span className="text-muted-foreground">—</span>
  if (d.cluster) {
    return (
      <span className="inline-flex items-center gap-1">
        <Layers className="h-3.5 w-3.5 text-primary" />
        {t("m6.cluster.joins", { code: d.cluster.hazard_code, n: d.cluster.detection_count })}
      </span>
    )
  }
  return <span className="text-muted-foreground">{t("m6.cluster.new")}</span>
}

// ── Detail panel ─────────────────────────────────────────────────────────────

type Mode = "idle" | "correct" | "reject" | "reopen" | "location"

const AUTO_NEXT_KEY = "validations.autoNext"

/** The review rule of parked vehicles, shown where the decision is taken: one rule for every validator. */
function ParkedVehicleRule() {
  const { t } = useM6Labels()
  return (
    <div className="rounded-lg border bg-muted/30 p-3 text-xs" role="note" aria-label={t("pv.rule.title")}>
      <p className="mb-1.5 font-semibold uppercase tracking-wide text-muted-foreground">{t("pv.rule.title")}</p>
      <p className="flex items-start gap-2"><CheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" /><span>{t("pv.rule.validate")}</span></p>
      <p className="mt-1 flex items-start gap-2"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" /><span>{t("pv.rule.reject")}</span></p>
    </div>
  )
}

function DetectionPanel({ item, initialMode, reasonLabel, onDecided, onChanged, onReasonAdded, notice, autoNext,
  onAutoNext, tick }: {
  item: M6Detection
  initialMode: Mode
  reasonLabel: (code: string | null) => string
  onDecided: (msg: string) => void
  notice: { msg: string; remaining: number } | null
  autoNext: boolean
  onAutoNext: (v: boolean) => void
  onChanged: () => void
  onReasonAdded: (r: RejectionReason) => void
  /** Background refresh tick of the page: re-check whether someone else changed this detection. */
  tick: number
}) {
  const L = useM6Labels()
  const { t } = L
  const { can } = useAuth()
  const canEdit = can("validations", "edit")
  const canReopen = can("validations", "delete")
  const canAddReason = can("validations", "add")

  // A new detection (keyed remount) opens at the top: otherwise the panel keeps the scroll position
  // of the previous one and looks unchanged after a decision.
  const topRef = useRef<HTMLDivElement>(null)
  useEffect(() => { topRef.current?.scrollIntoView({ block: "start" }) }, [])
  const [d, setD] = useState<DetectionDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>(initialMode)
  const [busy, setBusy] = useState(false)

  // Form fields
  const [note, setNote] = useState("")
  const [severity, setSeverity] = useState<string>("none")
  const [newType, setNewType] = useState(item.type)
  const [newSubtype, setNewSubtype] = useState<string>(item.subtype ?? "none")
  // From the shared cache (lib/api) when the type was already loaded: no wait, no request.
  const [reasons, setReasons] = useState<RejectionReason[] | null>(() => cachedRejectionReasons(item.type))
  const [reasonCode, setReasonCode] = useState("")
  const [reopenReason, setReopenReason] = useState("")
  const [addingReason, setAddingReason] = useState(false)
  const [newReasonLabel, setNewReasonLabel] = useState("")
  const [newReasonKind, setNewReasonKind] = useState<RejectionKind>("false_positive")

  const load = useCallback(() => {
    setLoadError(null)
    getDetection(item.id).then(setD).catch((err) => setLoadError(errorText(t, err, "m6")))
  }, [item.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load])

  // Someone else changed this detection while it was open: keep what is shown, say what happened,
  // and lock the actions until "Refresh" (no decision on a state the reviewer has not seen).
  const [external, setExternal] = useState<DetectionDetail | null>(null)
  const busyRef = useRef(false)
  const sig = (x: DetectionDetail) => `${x.review_status}|${x.reviewed_at ?? ""}|${x.location_status ?? ""}`
  useEffect(() => {
    if (!tick || !d || busyRef.current) return
    let alive = true
    getDetection(item.id)
      .then((fresh) => { if (alive && !busyRef.current && sig(fresh) !== sig(d)) setExternal(fresh) })
      .catch(() => { /* next tick */ })
    return () => { alive = false }
  }, [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const applyExternal = () => { if (external) { setD(external); setMode("idle") } setExternal(null) }

  const type = d?.type ?? item.type
  useEffect(() => {          // loaded when the detection opens (once per type, then from the cache)
    if (reasons) return
    fetchRejectionReasons(type).then(setReasons).catch(() => setReasons([]))
  }, [type, reasons])

  const cur = d ?? ({ ...item, history: [], hazard: null } as DetectionDetail)
  const status = cur.review_status
  const isFinal = FINAL_STATUSES.includes(status)
  const cluster = item.cluster

  const run = async (fn: () => Promise<unknown>, msg: string, decided = true) => {
    setBusy(true)
    busyRef.current = true
    try {
      await fn()
      toast.success(msg)
      if (decided) onDecided(msg)
      else {
        // Own change: reload before the background check may run again (else it looks like someone else's).
        await getDetection(item.id).then(setD).catch(() => load())
        onChanged()
      }
    } catch (err) {
      toast.error(errorText(t, err, "m6"))
      load()
    } finally {
      setBusy(false)
      busyRef.current = false
    }
  }

  const sevNum = severity === "none" ? undefined : Number(severity)
  const noteVal = note.trim() || undefined

  const accept = () => run(() => acceptDetection(cur.id, { severity_score: sevNum, note: noteVal }), t("m6.toast.accepted"))
  const correct = () => run(() => correctDetection(cur.id, {
    type: newType,
    subtype: newSubtype === "none" ? null : newSubtype,
    severity_score: newType === "pothole" ? sevNum : undefined,
    note: noteVal,
  }), t("m6.toast.corrected"))
  // a pothole detection that is in fact cracked / crumbling asphalt: accepted as "degraded road" (its own class
  // in the training dataset and in Label Studio)
  const acceptDegraded = () => run(() => correctDetection(cur.id, {
    type: "pothole", subtype: "degraded_road", severity_score: sevNum, note: noteVal,
  }), t("m6.toast.degraded"))
  const reject = () => run(() => rejectDetection(cur.id, { reason_code: reasonCode, note: noteVal }), t("m6.toast.rejected"))
  const reopen = () => run(() => reopenDetection(cur.id, reopenReason.trim()), t("m6.toast.reopened"), false)
    .then(() => { setMode("idle"); setReopenReason("") })

  const addReason = async () => {
    const label = newReasonLabel.trim()
    if (!label) return
    const code = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")
    setBusy(true)
    try {
      const created = await createRejectionReason({ detection_type: type, code, label, description: label, kind: newReasonKind })
      setReasons((xs) => [...(xs ?? []), created])
      onReasonAdded(created)
      setReasonCode(created.code)
      setAddingReason(false)
      setNewReasonLabel("")
      setNewReasonKind("false_positive")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("pmap.val.addReasonFailed"))
    } finally {
      setBusy(false)
    }
  }

  const subtypes = SUBTYPES[newType] ?? []
  const clip = resolveMinioUrl(cur.context_clip_url)
  const crop = resolveMinioUrl(cur.crop_url)
  const classChanged = cur.predicted_type && (cur.predicted_type !== cur.type || (cur.predicted_subtype ?? null) !== (cur.subtype ?? null))

  return (
    <>
      <div ref={topRef} />
      {notice && (
        <div role="status" className="flex items-start gap-2 border-b border-success/30 bg-success/10 px-4 py-2.5 text-sm sm:px-6">
          <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <span>
            <span className="font-medium">{notice.msg}.</span>{" "}
            {t("m6.val.nextShown", { n: notice.remaining })}
          </span>
        </div>
      )}
      <SheetHeader className="flex-row flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b py-3 pl-4 pr-14 sm:pl-6">
        <div className="min-w-0 space-y-1">
          <SheetTitle className="flex flex-wrap items-center gap-2">
            {L.hazardLabel(cur.type, cur.subtype)}
            {cur.subtype && hazardKind(cur.type, cur.subtype) === cur.type && <span className="text-sm font-normal text-muted-foreground">{L.subtypeLabel(cur.type, cur.subtype)}</span>}
            <StatusBadge status={status} />
          </SheetTitle>
          <SheetDescription className="font-mono text-xs">
            {t("m6.val.idLine", { id: cur.id.slice(0, 8), frame: cur.frame_number })}
            {cur.video_time_s != null && ` · ${t("m6.val.videoTime", { s: cur.video_time_s.toFixed(1) })}`}
          </SheetDescription>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Label htmlFor="val-auto-next" className="cursor-pointer text-xs font-normal">{t("m6.val.autoNext")}</Label>
          <Switch id="val-auto-next" checked={autoNext} onCheckedChange={onAutoNext} />
        </div>
      </SheetHeader>

      {external && (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm sm:px-6">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="flex-1">
            {external.review_status === "pending" || external.review_status === "location_pending"
              ? t("m6.live.panelReopened", { status: L.statusLabel(external.review_status) })
              : t("m6.live.panelChanged", {
                  status: L.statusLabel(external.review_status),
                  who: external.reviewed_by ?? t("m6.hist.system"),
                  at: external.reviewed_at ? L.fmtShort(external.reviewed_at) : "—",
                })}
          </span>
          <Button size="sm" variant="outline" onClick={applyExternal}><RotateCcw className="h-3.5 w-3.5" />{t("m6.live.refresh")}</Button>
        </div>
      )}
      <fieldset disabled={!!external} className="contents">
      <div className={cn("p-4 sm:p-6 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(24rem,1fr)] lg:p-0", external && "opacity-60")}>
        {/* Evidence: the frame, then its crop and the clip side by side */}
        <section className="space-y-3 lg:overflow-y-auto lg:p-5">
          {loadError && <p className="text-sm text-destructive">{loadError}</p>}
          <EvidenceFrame d={cur} imgClassName="lg:max-h-[min(46vh,34rem)]" />
          <div className="flex flex-wrap gap-4">
            {crop && (
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">{t("pmap.val.crop")}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <LightboxTrigger item={{ src: crop, title: t("pmap.val.crop") }} className="rounded-lg">
                  <img src={crop} alt={t("pmap.val.crop")} className="h-28 max-w-[10rem] rounded-lg bg-muted object-contain" />
                </LightboxTrigger>
              </div>
            )}
            {clip && (
              <div className="min-w-[14rem] flex-1">
                <p className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  <Video className="h-3.5 w-3.5" /> {t("m6.ev.clip")}
                </p>
                <VideoPlayer src={clip} className="max-h-56 w-full lg:max-h-[min(24vh,15rem)]" />
              </div>
            )}
          </div>
          {/* What was detected — under the evidence it describes: class, confidence, measured size, speed, times */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border p-4 sm:grid-cols-3 xl:grid-cols-4">
            <Info label={t("m6.ev.class")}>
              {L.typeLabel(cur.type)}{cur.subtype ? ` · ${L.subtypeLabel(cur.type, cur.subtype)}` : ""}
              {classChanged && (
                <p className="text-xs text-muted-foreground">
                  {t("m6.ev.predicted", { cls: `${L.typeLabel(cur.predicted_type!)}${cur.predicted_subtype ? ` · ${L.subtypeLabel(cur.predicted_type!, cur.predicted_subtype)}` : ""}` })}
                </p>
              )}
            </Info>
            <Info label={t("pmap.val.thConfidence")}>
              <ConfidenceBar value={cur.confidence} />
              <VerifierScore value={cur.verifier_score} />
            </Info>
            {cur.type === "pothole" && <PotholeSize d={cur} />}
            {cur.speed_kmh != null && <Info label={t("pmap.val.speed")}>{Math.round(cur.speed_kmh)} km/h</Info>}
            {cur.recorded_at && (
              <Info label={t("pv.time.recorded")}><span title={t("pv.time.recordedHint")}>{L.fmtDate(cur.recorded_at)}</span></Info>
            )}
            {cur.captured_at && <Info label={t("pmap.val.captured")}>{L.fmtDate(cur.captured_at)}</Info>}
            {cur.type === "traffic_sign" && !!cur.class_candidates?.length && (
              <p className="col-span-full text-xs text-muted-foreground">
                {t("sign.candidates")}: {cur.class_candidates.slice(0, 3).map((c) => `${L.subtypeLabel("traffic_sign", c.code)} ${Math.round(c.score * 100)}%`).join(" · ")}
              </p>
            )}
          </div>
        </section>

        <div className="mt-5 flex flex-col gap-4 lg:mt-0 lg:overflow-y-auto lg:border-l lg:p-5">
        {/* Decision — first thing beside the evidence: decide without scrolling */}
        {status === "pending" && canEdit && mode !== "reject" && (
          <section className="space-y-4 rounded-lg border p-4">
            {mode !== "correct" && (
              <>
                {cur.type === "pothole" && <SeveritySelect value={severity} onChange={setSeverity} />}
                {cur.type === "parked_vehicle" && <ParkedVehicleRule />}
                <NoteField value={note} onChange={setNote} />
                <div className="flex flex-wrap gap-2">
                  <Button className="flex-1 bg-success text-white hover:bg-success/90" disabled={busy} onClick={accept}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}{t("m6.act.accept")}
                  </Button>
                  <Button variant="outline" className="flex-1" disabled={busy} onClick={() => setMode("correct")}>
                    <Edit2 className="h-4 w-4" />{t("m6.act.correct")}
                  </Button>
                  <Button variant="outline" className="flex-1 border-destructive/30 text-destructive hover:bg-destructive/10" disabled={busy} onClick={() => setMode("reject")}>
                    <XCircle className="h-4 w-4" />{t("m6.act.reject")}
                  </Button>
                </div>
                {cur.type === "pothole" && cur.subtype !== "degraded_road" && (
                  <Button variant="outline" className="w-full border-amber-500/40 text-amber-800 hover:bg-amber-500/10 dark:text-amber-300"
                          disabled={busy} onClick={acceptDegraded} title={t("m6.act.degradedHint")}>
                    <CheckCircle className="h-4 w-4" />{t("m6.act.degraded")}
                  </Button>
                )}
              </>
            )}

            {mode === "correct" && (
              <div className="space-y-3">
                <p className="text-sm font-medium">{t("m6.act.correctTitle")}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>{t("m6.filter.type")}</Label>
                    <Select value={newType} onValueChange={(v) => { setNewType(v); setNewSubtype("none") }}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set<string>([...DETECTION_TYPES, cur.type])).map((ty) => (
                          <SelectItem key={ty} value={ty}>{L.typeLabel(ty)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {newType === "traffic_sign" ? (
                    <SignPicker value={newSubtype === "none" ? null : newSubtype} onChange={setNewSubtype}
                      candidates={cur.class_candidates}
                      extraCodes={[cur.subtype, cur.predicted_subtype].filter((c): c is string => !!c && cur.type === "traffic_sign")} />
                  ) : subtypes.length > 0 && (
                    <div className="space-y-1.5">
                      <Label>{t("pmap.val.subtype")}</Label>
                      <Select value={newSubtype} onValueChange={setNewSubtype}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">—</SelectItem>
                          {Array.from(new Set([...subtypes, ...(cur.subtype && newType === cur.type && cur.type !== "pothole" ? [cur.subtype] : [])])).map((s) => (
                            <SelectItem key={s} value={s}>{L.subtypeLabel(newType, s)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  {newType === "pothole" && <SeveritySelect value={severity} onChange={setSeverity} />}
                </div>
                <NoteField value={note} onChange={setNote} />
                <div className="flex gap-2">
                  <Button className="flex-1" disabled={busy || (newType === cur.type && (newSubtype === "none" ? null : newSubtype) === (cur.subtype ?? null) && newType !== "pothole")} onClick={correct}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}{t("m6.act.saveCorrection")}
                  </Button>
                  <Button variant="outline" className="flex-1" onClick={() => setMode("idle")}>{t("common.cancel")}</Button>
                </div>
              </div>
            )}
          </section>
        )}

        {(status === "pending" || status === "location_pending") && canEdit && mode === "reject" && (
          <section className="space-y-3 rounded-lg border border-destructive/30 p-4">
            <div className="flex items-center justify-between">
              <Label>{t("pmap.val.rejectionReason")} <span className="text-destructive">*</span></Label>
              {canAddReason && (
                <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs text-primary" onClick={() => setAddingReason(true)}>
                  <Plus className="h-3.5 w-3.5" /> {t("pmap.val.addReason")}
                </Button>
              )}
            </div>
            <div className="grid max-h-72 gap-2 overflow-y-auto pr-1" role="radiogroup" aria-label={t("pmap.val.rejectionReason")}>
              {reasons === null ? (
                <p className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t("pmap.val.loadingReasons")}</p>
              ) : !reasons.length ? (
                <p className="py-4 text-center text-sm text-muted-foreground">{t("pmap.val.noReasons")}</p>
              ) : REJECTION_KINDS.map((k) => {
                // parked vehicles: "away from the road" has ONE reason (ai_off_road, with the review rule) — the
                // general "not road-side" would be a second answer for the same case
                const group = reasons.filter((r) => kindOf(r) === k && !(type === "parked_vehicle" && r.code === "not_road_side"))
                if (!group.length) return null
                return (
                  <div key={k} className="space-y-1.5" role="group" aria-label={t(`rej.kind.${k}`)}>
                    <p className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" title={t(`rej.kind.${k}.help`)}>
                      <span className={cn("h-2 w-2 shrink-0 rounded-full border", KIND_BADGE[k])} />{t(`rej.kind.${k}`)}
                    </p>
                    {group.map((r) => (
                      <button key={r.id} type="button" role="radio" aria-checked={reasonCode === r.code} onClick={() => setReasonCode(r.code)}
                        className={cn("flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                          reasonCode === r.code ? "border-destructive bg-destructive/10" : "bg-muted/30 hover:border-destructive/50")}>
                        <span className={cn("mt-0.5 h-4 w-4 shrink-0 rounded-full border-2", reasonCode === r.code ? "border-destructive bg-destructive" : "border-muted-foreground")} />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{L.tl(`rej.code.${r.code}`, r.label)}{r.is_custom && <span className="ml-1.5 text-xs text-muted-foreground">{t("pmap.val.custom")}</span>}</span>
                          {t(`rej.desc.${type}.${r.code}`) !== `rej.desc.${type}.${r.code}`
                            ? <span className="block text-xs text-muted-foreground">{t(`rej.desc.${type}.${r.code}`)}</span>
                            : r.description && r.description !== r.label && t(`rej.code.${r.code}`) === `rej.code.${r.code}` && <span className="block text-xs text-muted-foreground">{r.description}</span>}
                        </span>
                      </button>
                    ))}
                  </div>
                )
              })}
            </div>
            {addingReason && (
              <div className="flex flex-wrap gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2">
                <Input className="h-8 min-w-40 flex-1 text-sm" placeholder={t("pmap.val.reasonLabelPlaceholder")} value={newReasonLabel} onChange={(e) => setNewReasonLabel(e.target.value)} />
                <Select value={newReasonKind} onValueChange={(v) => setNewReasonKind(v as RejectionKind)}>
                  <SelectTrigger className="h-8 w-full text-xs sm:w-56" aria-label={t("rej.kind.label")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {REJECTION_KINDS.map((k) => <SelectItem key={k} value={k} className="text-xs">{t(`rej.kind.${k}`)}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button size="sm" className="h-8" disabled={busy || !newReasonLabel.trim()} onClick={addReason}>{t("pmap.val.saveSelect")}</Button>
                <Button size="sm" variant="ghost" className="h-8" onClick={() => setAddingReason(false)}>{t("common.cancel")}</Button>
              </div>
            )}
            <NoteField value={note} onChange={setNote} />
            <div className="flex gap-2">
              <Button variant="destructive" className="flex-1" disabled={busy || !reasonCode} onClick={reject}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}{t("pmap.val.confirmReject")}
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => setMode("idle")}>{t("common.cancel")}</Button>
            </div>
          </section>
        )}

        {/* Location */}
        <section className="space-y-2 rounded-lg border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">{t("pmap.val.thLocation")}</p>
            <LocationBadge status={cur.location_status} source={cur.location_source} />
          </div>
          <p className="font-mono text-sm">
            {cur.latitude != null && cur.longitude != null ? `${cur.latitude.toFixed(6)}, ${cur.longitude.toFixed(6)}` : t("m6.loc.none")}
          </p>
          {(cur.location_name || cur.city || cur.country) && (
            <p className="text-sm text-muted-foreground">{[cur.location_name, cur.city, cur.country].filter(Boolean).join(" · ")}</p>
          )}
          {cur.raw_gps_text && (
            <p className="text-xs text-muted-foreground">{t("pmap.val.rawOcr")}: <code className="rounded bg-muted px-1.5 py-0.5">{cur.raw_gps_text}</code></p>
          )}
          {status === "pending" && canEdit && mode !== "location" && (
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setMode("location")}>
              <Edit2 className="h-3.5 w-3.5" /> {t("m6.act.adjustLocation")}
            </Button>
          )}
        </section>

        {/* Location review */}
        {d && (status === "location_pending" || mode === "location") && (
          // A detection waiting for its position: the position review is the task, so it comes first.
          <div className={cn(status === "location_pending" && "order-first")}>
            <LocationReview d={d} canEdit={canEdit && (status === "location_pending" || status === "pending")}
              onSaved={() => { setMode("idle"); load(); onChanged() }} />
          </div>
        )}

        {/* Cluster */}
        <section className="flex items-start gap-3 rounded-lg border p-4">
          <Layers className="mt-0.5 h-4 w-4 text-primary" />
          <div className="text-sm">
            <p className="font-medium">{t("m6.col.cluster")}</p>
            {cur.hazard ? (
              <p>{t("m6.cluster.member", { code: cur.hazard.code })}
                {cur.hazard.detection_count != null && <span className="text-muted-foreground"> · {t("m6.cluster.count", { n: cur.hazard.detection_count })}</span>}
              </p>
            ) : cur.hazard_code ? (
              <p>{t("m6.cluster.member", { code: cur.hazard_code })}</p>
            ) : cur.location_status !== "confirmed" ? (
              <p className="text-muted-foreground">{t("m6.cluster.afterLocation")}</p>
            ) : cluster ? (
              <p>{t("m6.cluster.joins", { code: cluster.hazard_code, n: cluster.detection_count })}</p>
            ) : cluster === null ? (
              <p>{t("m6.cluster.new")}</p>
            ) : (
              <p className="text-muted-foreground">—</p>
            )}
          </div>
        </section>

        {/* Decision info */}
        {status === "rejected" && (
          <section className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">{t("m6.rej.title")}</p>
            <p>{reasonLabel(cur.rejection_code)}{cur.rejection_source && <Badge variant="outline" className="ml-2 text-[10px]">{t(`m6.rej.${cur.rejection_source}`)}</Badge>}</p>
            {cur.review_note && <p className="mt-1 italic text-muted-foreground">&ldquo;{cur.review_note}&rdquo;</p>}
          </section>
        )}


        {status === "location_pending" && canEdit && mode !== "reject" && (
          <div className="flex justify-end">
            <Button variant="outline" className="border-destructive/30 text-destructive hover:bg-destructive/10" onClick={() => setMode("reject")}>
              <XCircle className="h-4 w-4" />{t("m6.act.reject")}
            </Button>
          </div>
        )}

        {isFinal && canReopen && (
          <section className="space-y-3 border-t pt-4">
            {mode !== "reopen" ? (
              <Button variant="outline" onClick={() => setMode("reopen")}><RotateCcw className="h-4 w-4" />{t("m6.act.reopen")}</Button>
            ) : (
              <>
                <Label htmlFor="reopen-reason">{t("m6.act.reopenReason")} <span className="text-destructive">*</span></Label>
                <Textarea id="reopen-reason" rows={2} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} />
                <p className="text-xs text-muted-foreground">{t("m6.act.reopenHint")}</p>
                <div className="flex gap-2">
                  <Button disabled={busy || !reopenReason.trim()} onClick={reopen}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}{t("m6.act.reopen")}
                  </Button>
                  <Button variant="outline" onClick={() => setMode("idle")}>{t("common.cancel")}</Button>
                </div>
              </>
            )}
          </section>
        )}

        {/* The AI's own record (model, decision, reasoning): not needed to decide — folded away */}
        <AiDisclosure d={cur}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Info label={t("m6.ev.model")}>
              {cur.model_name ?? "—"}{cur.model_card_version && <span className="text-xs text-muted-foreground"> · {cur.model_card_version}</span>}
              {cur.model_version && <p className="break-all font-mono text-[11px] text-muted-foreground">{cur.model_version}</p>}
              {cur.verifier_model && (
                <p className="break-all font-mono text-[11px] text-muted-foreground">
                  {t("ai.verifierShort")}: {cur.verifier_card_version ? `${cur.verifier_card_version} · ` : ""}{cur.verifier_model}
                </p>
              )}
            </Info>
            {cur.ai_decision && (
              <Info label={t("ai.ev.decision")}>
                <span className="flex flex-wrap items-center gap-1.5">
                  {t(`ai.decision.${cur.ai_decision}`)}
                  <AiBadges d={cur} />
                </span>
                {cur.ai_decision_reason && (
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <AiReasonBadge reason={cur.ai_decision_reason} />{cur.ai_decision_reason}
                  </p>
                )}
                {cur.audit_sample && <p className="text-xs text-muted-foreground">{t("ai.badge.auditHint")}</p>}
              </Info>
            )}
            <Info label={t("pv.time.processed")}>{L.fmtDate(cur.created_at)}</Info>
            <Info label={t("m6.ev.job")}><span className="font-mono text-xs">{cur.job_id.slice(0, 8)}</span></Info>
          </div>
          <AiReasoningPanel d={cur} className="border-0 p-0" />
        </AiDisclosure>

        {/* History */}
        <details className="group rounded-lg border">
          <summary className="flex cursor-pointer select-none list-none items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
            {t("m6.hist.title")}
          </summary>
          <div className="border-t p-3">
            {d ? <HistoryTimeline items={d.history ?? []} /> : <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          </div>
        </details>
        </div>
      </div>
      </fieldset>
    </>
  )
}

/**
 * Measured size of a pothole: the width of its box on the road, from the camera calibration of the
 * video (ai_details.size, written by the processor). Not every video gives one — the camera calibrates
 * itself on the cars it meets — and only the width is measured: the length along the road is not.
 */
function PotholeSize({ d }: { d: Pick<M6Detection, "ai_details"> }) {
  const { t, locale } = useM6Labels()
  const size = d.ai_details?.size
  const w = typeof size?.width_m === "number" && size.width_m > 0 ? size.width_m : null
  if (w == null) {
    return <Info label={t("m6.ev.size")}><span className="text-muted-foreground" title={t("m6.ev.sizeNoneHint")}>{t("m6.ev.sizeNone")}</span></Info>
  }
  const text = w < 1
    ? `${Math.round(w * 100)} cm`
    : `${w.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} m`
  return (
    <Info label={t("m6.ev.size")}>
      <span title={t("m6.ev.sizeHint")}>{t("m6.ev.sizeWidth", { w: text })}</span>
    </Info>
  )
}

function SeveritySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useM6Labels()
  return (
    <div className="space-y-1.5">
      <Label>{t("pmap.val.severity")}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger><SelectValue placeholder={t("pmap.val.selectSeverity")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="none">—</SelectItem>
          {[0, 1, 2, 3].map((n) => <SelectItem key={n} value={String(n)}>{t(`pmap.val.sev${n}`)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

function NoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useM6Labels()
  const id = useId()
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{t("m6.common.noteOptional")}</Label>
      <Textarea id={id} rows={2} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}
