"use client"

/**
 * Speed limits registered by hand on road sections (backend m03_maps /speed-sections). The mobile app uses them
 * where no sign was detected; here they are compared with our accepted signs, with what drivers reported, and a
 * wrong one is switched off. View: detections:view — changes: detections:edit.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { AlertTriangle, CheckCircle2, Gauge, Info, Loader2, Maximize, MessageSquareWarning, PowerOff, RefreshCw } from "lucide-react"
import { Sidebar } from "@/components/sidebar"
import { Topbar } from "@/components/topbar"
import { RequirePermission } from "@/components/require-permission"
import { PageHeader } from "@/components/page-header"
import { StatCard } from "@/components/stat-card"
import { StatusBadge, type BadgeTone } from "@/components/status-badge"
import { DataCard, DataToolbar, TOOLBAR_SELECT } from "@/components/data-toolbar"
import { SECTION_COLORS, SpeedSectionsMap, toneOf, type SectionTone } from "@/components/speed-sections-map"
import { useAuth } from "@/components/auth-provider"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { errorText } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { reviewSpeedSections, switchSpeedSection, syncSpeedSections, type SectionsReview, type SpeedSection } from "@/lib/speed-sections-api"
import { cn } from "@/lib/utils"

type Filter = "all" | "same" | "different" | "none" | "reported" | "off"
const FILTERS: Record<Filter, { label: string; keep: (s: SpeedSection) => boolean }> = {
  all: { label: "sl.filter.all", keep: () => true },
  different: { label: "sl.kpi.different", keep: (s) => s.enabled && s.status === "different" },
  reported: { label: "sl.kpi.reported", keep: (s) => s.enabled && s.reports > 0 },
  same: { label: "sl.kpi.same", keep: (s) => s.enabled && s.status === "same" },
  none: { label: "sl.filter.none", keep: (s) => s.enabled && s.status === "none" },
  off: { label: "sl.kpi.off", keep: (s) => !s.enabled },
}
const BADGE: Record<SectionTone, BadgeTone> = { same: "green", different: "red", none: "blue", off: "slate" }

export default function SpeedLimitsPage() {
  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="lg:pl-64">
        <Topbar />
        <div className="px-4 py-6 sm:px-6 lg:px-8">
          <RequirePermission module="detections">
            <SpeedLimitsScreen />
          </RequirePermission>
        </div>
      </main>
    </div>
  )
}

function SpeedLimitsScreen() {
  const { t, locale } = useI18n()
  const { can } = useAuth()
  const canEdit = can("detections", "edit")
  const [data, setData] = useState<SectionsReview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>("all")
  const [search, setSearch] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await reviewSpeedSections())
      setLoadError(null)
    } catch (e) {
      setLoadError(errorText(t, e, "sl"))
    }
  }, [t])
  useEffect(() => { void load() }, [load])

  const all = useMemo(() => data?.sections ?? [], [data])
  const count = (f: Filter) => all.filter(FILTERS[f].keep).length
  const shown = useMemo(() => {
    const q = search.trim().toLocaleLowerCase()
    return all.filter((s) => FILTERS[filter].keep(s) && (!q || s.name.toLocaleLowerCase().includes(q) || s.id === q))
  }, [all, filter, search])
  // A section chosen before the filter changed stays open only while it is listed.
  const selected = shown.some((s) => s.id === selectedId) ? selectedId : null

  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (selected) list.current?.querySelector('[aria-expanded="true"]')?.scrollIntoView({ block: "nearest" })
  }, [selected])

  const date = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })

  async function sync() {
    setSyncing(true)
    try {
      const r = await syncSpeedSections()
      toast.success(t("sl.synced", { added: r.added ?? 0, changed: r.changed ?? 0, removed: r.removed ?? 0 }))
    } catch (e) {
      toast.error(errorText(t, e, "sl"))
    } finally {
      await load()
      setSyncing(false)
    }
  }

  async function toggle(s: SpeedSection, enabled: boolean) {
    setBusyId(s.id)
    try {
      await switchSpeedSection(s.id, enabled)
      toast.success(t(enabled ? "sl.enabled" : "sl.disabled"))
      await load()
    } catch (e) {
      toast.error(errorText(t, e, "sl"))
    } finally {
      setBusyId(null)
    }
  }

  const last = data?.last_sync
  return (
    <>
      <PageHeader
        title={t("sl.nav")}
        description={t("sl.subtitle")}
        actions={canEdit && data?.configured && (
          <Button variant="outline" size="sm" onClick={sync} disabled={syncing}>
            {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            {t("sl.sync")}
          </Button>
        )}
      />
      {loadError && <Alert variant="destructive" className="mb-4"><AlertDescription>{loadError}</AlertDescription></Alert>}
      {data && !data.configured && <Alert className="mb-4"><Info /><AlertDescription>{t("sl.notConfigured")}</AlertDescription></Alert>}
      {last?.ok === false && last.at && (
        <Alert className="mb-4"><AlertTriangle /><AlertDescription>{t("sl.lastSyncFailed", { date: date(last.at) })}</AlertDescription></Alert>
      )}
      {!data ? (
        !loadError && <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatCard icon={Gauge} tone="blue" value={all.length} label={t("sl.kpi.all")} onClick={() => setFilter("all")} />
            <StatCard icon={CheckCircle2} tone="green" value={count("same")} label={t("sl.kpi.same")} onClick={() => setFilter("same")} />
            <StatCard icon={AlertTriangle} tone="red" value={count("different")} label={t("sl.kpi.different")} onClick={() => setFilter("different")} />
            <StatCard icon={MessageSquareWarning} tone="orange" value={count("reported")} label={t("sl.kpi.reported")} onClick={() => setFilter("reported")} />
            <StatCard icon={PowerOff} tone="slate" value={count("off")} label={t("sl.kpi.off")} onClick={() => setFilter("off")} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <DataCard className="order-2 flex flex-col xl:order-1 xl:h-[calc(100dvh-19rem)] xl:min-h-[28rem]">
              <DataToolbar search={search} onSearch={setSearch} placeholder={t("sl.search")}>
                <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
                  <SelectTrigger className={cn(TOOLBAR_SELECT, "sm:flex-1")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(FILTERS) as Filter[]).map((f) => <SelectItem key={f} value={f}>{t(FILTERS[f].label)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </DataToolbar>
              {shown.length ? (
                <ul ref={list} className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
                  {shown.map((s) => (
                    <SectionRow key={s.id} s={s} open={s.id === selected} canEdit={canEdit} busy={busyId === s.id} date={date}
                      onOpen={() => setSelectedId(s.id === selected ? null : s.id)} onToggle={(on) => toggle(s, on)} />
                  ))}
                </ul>
              ) : <p className="flex-1 px-4 py-12 text-center text-sm text-muted-foreground">{t("sl.empty")}</p>}
              <p className="flex flex-wrap justify-between gap-x-4 border-t border-border px-4 py-2 text-xs text-muted-foreground">
                <span>{t("sl.count", { n: shown.length, total: all.length })}</span>
                {last?.ok && last.at && <span>{t("sl.lastSync", { date: date(last.at) })}</span>}
              </p>
            </DataCard>
            <div className="relative order-1 xl:order-2">
              <SpeedSectionsMap sections={shown} selectedId={selected} onSelect={setSelectedId} label={t("sl.map")}
                className="h-[22rem] w-full xl:h-[calc(100dvh-19rem)] xl:min-h-[28rem]" />
              {selected && (
                <Button variant="outline" size="sm" className="absolute bottom-3 left-3 z-10 bg-card shadow-sm" onClick={() => setSelectedId(null)}>
                  <Maximize />{t("sl.showAll")}
                </Button>
              )}
              <div className="pointer-events-none absolute bottom-6 right-3 z-10 hidden flex-col sm:flex gap-1 rounded-lg border border-border bg-card/95 px-3 py-2 text-xs shadow-sm">
                {(Object.keys(SECTION_COLORS) as SectionTone[]).map((k) => (
                  <span key={k} className="flex items-center gap-2"><span className="h-1 w-5 rounded-full" style={{ background: SECTION_COLORS[k] }} />{t(`sl.status.${k}`)}</span>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}

function LimitSign({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full border-4 border-[#E0182F] bg-white text-xs font-bold tabular-nums text-neutral-900", className)}>{value}</span>
  )
}

function SectionRow({ s, open, canEdit, busy, date, onOpen, onToggle }: {
  s: SpeedSection; open: boolean; canEdit: boolean; busy: boolean; date: (iso: string) => string
  onOpen: () => void; onToggle: (on: boolean) => void
}) {
  const { t, locale } = useI18n()
  const tone = toneOf(s)
  const metres = (m: number) => m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km`
  return (
    <li className={cn(open && "bg-primary/5")}>
      <button type="button" onClick={onOpen} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
        <LimitSign value={s.limit_kmh} className={cn(!s.enabled && "opacity-50 grayscale")} />
        <span className="min-w-0 flex-1">
          <span className={cn("block text-sm font-medium text-foreground", !open && "truncate")}>{s.name}</span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {s.id} · {metres(s.length_m)}{s.reports > 0 && ` · ${s.reports === 1 ? t("sl.reports.one") : t("sl.reports.many", { n: s.reports })}`}
          </span>
        </span>
        <StatusBadge tone={BADGE[tone]}>{t(`sl.status.${tone}`)}</StatusBadge>
      </button>
      {open && (
        <div className="space-y-3 px-4 pb-4 pl-16 text-sm">
          {s.alert_above_kmh > s.limit_kmh && <p className="text-muted-foreground">{t("sl.alertAbove", { v: s.alert_above_kmh })}</p>}
          {s.signs.length ? (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("sl.signs")}</p>
              <ul className="space-y-1">
                {s.signs.map((g) => (
                  <li key={g.id}>
                    <Link href={`/detections?detection=${encodeURIComponent(g.id)}`} className="inline-flex items-center gap-2 text-primary hover:underline">
                      <LimitSign value={g.limit_kmh} className="size-6 border-[3px] text-[9px]" />
                      {t(g.after_m < 0 ? "sl.signBefore" : "sl.signAfter", { d: metres(Math.abs(g.after_m)) })}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="text-muted-foreground">{t("sl.noSigns")}</p>}
          {tone === "different" && <p className="text-muted-foreground">{t("sl.differentHelp")}</p>}
          <label className="flex items-center gap-2.5 font-medium text-foreground">
            <Switch checked={s.enabled} disabled={!canEdit || busy} onCheckedChange={onToggle} />
            {t("sl.use")}
          </label>
          {s.enabled_by && s.enabled_at && <p className="text-xs text-muted-foreground">{t("sl.switchedBy", { name: s.enabled_by, date: date(s.enabled_at) })}</p>}
        </div>
      )}
    </li>
  )
}
