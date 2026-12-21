"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { CheckCircle2, FileCheck2, History, Loader2, Smartphone, Undo2, UserX } from "lucide-react"
import { Sidebar } from "@/components/sidebar"
import { Topbar } from "@/components/topbar"
import { RequirePermission } from "@/components/require-permission"
import { PageHeader } from "@/components/page-header"
import { SectionCard } from "@/components/section-card"
import { StatCard } from "@/components/stat-card"
import { DataCard, DataToolbar, TOOLBAR_SELECT } from "@/components/data-toolbar"
import { TablePagination } from "@/components/table-pagination"
import { LegalBadge, LegalLinks } from "@/components/legal-status"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorText } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { LEGAL_KINDS, listLegal, type LegalKind, type LegalSubject, type LegalSubjects } from "@/lib/legal-api"
import { cn } from "@/lib/utils"

export default function LegalAdminPage() {
  const { t } = useI18n()
  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="lg:pl-64">
        <Topbar />
        <div className="px-4 py-6 sm:px-6 lg:px-8">
          <PageHeader title={t("lg.title")} />
          <RequirePermission module="users">
            <Validations />
          </RequirePermission>
        </div>
      </main>
    </div>
  )
}

/** Version and time of one text, as it was answered. */
function Answer({ row, kind }: { row: LegalSubject; kind: LegalKind }) {
  const { t, locale } = useI18n()
  const d = row.documents.find((x) => x.document === kind)
  if (!d) return <span className="text-muted-foreground">—</span>
  const at = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })
  return (
    <div className="whitespace-nowrap text-xs">
      <div className={cn("text-foreground", d.withdrawn_at && "text-muted-foreground line-through")}>{at(d.accepted_at)}</div>
      {d.withdrawn_at
        ? <div className="text-red-700 dark:text-red-400">{t("lg.withdrawnOn", { date: at(d.withdrawn_at) })}</div>
        : <div className="text-muted-foreground">{t("lg.version", { v: d.version })} · {d.language.toUpperCase()}</div>}
    </div>
  )
}

function Validations() {
  const { t } = useI18n()
  const [search, setSearch] = useState("")
  const [debounced, setDebounced] = useState("")
  const [status, setStatus] = useState("all")
  const [who, setWho] = useState("all")
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [data, setData] = useState<LegalSubjects | null>(null)
  const [loading, setLoading] = useState(true)
  const req = useRef(0)

  useEffect(() => {
    const h = setTimeout(() => { setDebounced(search.trim()); setPage(0) }, 300)
    return () => clearTimeout(h)
  }, [search])

  const load = useCallback(async () => {
    const id = ++req.current
    setLoading(true)
    try {
      const res = await listLegal({ search: debounced, status, who, skip: page * pageSize, limit: pageSize })
      if (id === req.current) setData(res)
    } catch (e) {
      if (id === req.current) toast.error(errorText(t, e, "users"))
    } finally {
      if (id === req.current) setLoading(false)
    }
  }, [debounced, status, who, page, pageSize, t])
  useEffect(() => { load() }, [load])

  const c = data?.counts
  const items = data?.items ?? []
  return (
    <>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={CheckCircle2} tone="green" value={c?.accepted ?? "—"} label={t("lg.kpi.accepted")} />
        <StatCard icon={History} tone="orange" value={c?.outdated ?? "—"} label={t("lg.kpi.outdated")} />
        <StatCard icon={Undo2} tone="red" value={c?.withdrawn ?? "—"} label={t("lg.kpi.withdrawn")} />
        <Link href="/admin/users?legal=none" className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <StatCard icon={UserX} tone="slate" value={c?.accounts_without ?? "—"} label={t("lg.kpi.without")} />
        </Link>
      </div>

      <SectionCard icon={FileCheck2} tone="blue" title={t("lg.texts")} description={t("lg.textsHint")} className="mb-5">
        <LegalLinks />
      </SectionCard>

      <DataCard>
        <DataToolbar search={search} onSearch={setSearch} placeholder={t("lg.search")}>
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0) }}>
            <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("lg.filter.all")}</SelectItem>
              {(["accepted", "outdated", "withdrawn"] as const).map((s) => <SelectItem key={s} value={s}>{t(`lg.status.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={who} onValueChange={(v) => { setWho(v); setPage(0) }}>
            <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("lg.person")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("lg.who.all")}</SelectItem>
              <SelectItem value="account">{t("lg.who.account")}</SelectItem>
              <SelectItem value="guest">{t("lg.who.guest")}</SelectItem>
            </SelectContent>
          </Select>
        </DataToolbar>

        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="pl-4">{t("lg.person")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("lg.phone")}</TableHead>
              <TableHead>{t("common.status")}</TableHead>
              {LEGAL_KINDS.map((k) => <TableHead key={k} className="hidden lg:table-cell">{t(`lg.short.${k}`)}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-28 text-center text-sm text-muted-foreground">
                  {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : t("lg.empty")}
                </TableCell>
              </TableRow>
            ) : items.map((r) => (
              <TableRow key={`${r.device_id}/${r.user?.id ?? ""}`} className={cn("h-11", loading && "opacity-60")}>
                <TableCell className="py-1.5 pl-4">
                  <div className={cn("font-medium", r.user ? "text-foreground" : "text-muted-foreground")}>{r.user?.full_name ?? t("lg.guest")}</div>
                  <div className="text-xs text-muted-foreground">{r.user?.email ?? t("lg.phoneId", { id: r.device_id.slice(0, 8) })}</div>
                </TableCell>
                <TableCell className="hidden py-1.5 md:table-cell">
                  <div className="flex items-center gap-1.5 text-sm"><Smartphone className="h-3.5 w-3.5 text-muted-foreground" />{r.device_model ?? "—"}</div>
                  <div className="text-xs text-muted-foreground">
                    {[r.platform === "ios" ? "iOS" : r.platform && "Android", r.os_version].filter(Boolean).join(" ")}
                    {r.app_version && ` · v${r.app_version}`}
                  </div>
                </TableCell>
                <TableCell className="py-1.5"><LegalBadge status={r.status} /></TableCell>
                {LEGAL_KINDS.map((k) => <TableCell key={k} className="hidden py-1.5 lg:table-cell"><Answer row={r} kind={k} /></TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination loading={loading} page={page + 1} pageSize={pageSize} total={data?.total ?? 0}
          onPageChange={(p) => setPage(p - 1)} onPageSizeChange={(n) => { setPageSize(n); setPage(0) }} pageSizes={[25, 50, 100]} />
      </DataCard>
    </>
  )
}
