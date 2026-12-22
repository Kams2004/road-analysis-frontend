"use client"

/** Subscriptions: the mobile app's paid access — figures and every Mobile Money payment (backend /billing/admin). */
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { BadgeCheck, CalendarClock, Clock, Hourglass, Wallet } from "lucide-react"
import { Sidebar } from "@/components/sidebar"
import { Topbar } from "@/components/topbar"
import { RequirePermission } from "@/components/require-permission"
import { useAuth } from "@/components/auth-provider"
import { PageHeader } from "@/components/page-header"
import { StatCard } from "@/components/stat-card"
import { StatusBadge } from "@/components/status-badge"
import { DataCard, DataToolbar, TOOLBAR_SELECT } from "@/components/data-toolbar"
import { TablePagination } from "@/components/table-pagination"
import { MethodLogo, PaymentDialog, PaymentStatusBadge } from "@/components/billing-status"
import { Skeleton } from "@/components/ui/skeleton"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorText } from "@/lib/auth-api"
import {
  formatFrancs, getBillingSummary, listPayments, METHOD_KEYS,
  type AdminPayment, type AdminPayments, type BillingSummary, type Payment,
} from "@/lib/billing-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const COLS = 8

export default function PaymentsPage() {
  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="lg:pl-64">
        <Topbar />
        <div className="px-4 py-6 sm:px-6 lg:px-8">
          <RequirePermission module="billing">
            <Payments />
          </RequirePermission>
        </div>
      </main>
    </div>
  )
}

function Payments() {
  const { t, locale } = useI18n()
  const { can } = useAuth()
  const [summary, setSummary] = useState<BillingSummary | null>(null)
  const [search, setSearch] = useState("")
  const [debounced, setDebounced] = useState("")
  const [status, setStatus] = useState("all")
  const [method, setMethod] = useState("all")
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [data, setData] = useState<AdminPayments | null>(null)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState<AdminPayment | null>(null)
  const req = useRef(0)

  const loadSummary = useCallback(() => {
    getBillingSummary().then(setSummary).catch((e) => toast.error(errorText(t, e, "bl")))
  }, [t])
  useEffect(() => { loadSummary() }, [loadSummary])

  useEffect(() => {
    const h = setTimeout(() => { setDebounced(search.trim()); setPage(0) }, 300)
    return () => clearTimeout(h)
  }, [search])

  const load = useCallback(async () => {
    const id = ++req.current
    setLoading(true)
    try {
      const res = await listPayments({ status, method, q: debounced, limit: pageSize, offset: page * pageSize })
      if (id === req.current) setData(res)
    } catch (e) {
      if (id === req.current) toast.error(errorText(t, e, "bl"))
    } finally {
      if (id === req.current) setLoading(false)
    }
  }, [status, method, debounced, page, pageSize, t])
  useEffect(() => { load() }, [load])

  const onChecked = (next: Payment) => {
    setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === next.id ? { ...x, ...next } : x)) } : d))
    setOpen((o) => (o && o.id === next.id ? { ...o, ...next } : o))
    loadSummary()
  }

  const at = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" })
  const kpi = (v: number | undefined, fmt: (n: number) => React.ReactNode = (n) => n.toLocaleString(locale)) =>
    v === undefined ? <Skeleton className="my-1 h-5 w-14" /> : fmt(v)
  const items = data?.items ?? []
  const first = loading && !data

  return (
    <>
      <PageHeader title={
        <span className="flex flex-wrap items-center gap-2">
          {t("bl.title")}
          {summary?.simulated && <StatusBadge tone="blue" className="text-xs">{t("bl.simulated")}</StatusBadge>}
        </span>
      } />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5">
        <StatCard icon={Hourglass} tone="orange" value={kpi(summary?.phones_in_trial)} label={t("bl.kpi.trial")} />
        <StatCard icon={BadgeCheck} tone="green" value={kpi(summary?.subscribers)} label={t("bl.kpi.subscribers")} />
        <StatCard icon={Wallet} tone="blue" value={kpi(summary?.revenue_month, (n) => formatFrancs(n, locale))} label={t("bl.kpi.revenue")} />
        <StatCard icon={CalendarClock} tone="purple" value={kpi(summary?.payments_month)} label={t("bl.kpi.payments")} />
        <StatCard icon={Clock} tone={summary?.pending ? "red" : "slate"} value={kpi(summary?.pending)} label={t("bl.kpi.pending")}
          onClick={summary?.pending ? () => { setStatus("pending"); setPage(0) } : undefined} />
      </div>

      <DataCard>
        <DataToolbar search={search} onSearch={setSearch} placeholder={t("bl.search")}>
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0) }}>
            <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("bl.filter.allStatus")}</SelectItem>
              {(["pending", "successful", "failed"] as const).map((s) => <SelectItem key={s} value={s}>{t(`bl.status.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={method} onValueChange={(v) => { setMethod(v); setPage(0) }}>
            <SelectTrigger className={TOOLBAR_SELECT} aria-label={t("bl.col.method")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("bl.filter.allMethods")}</SelectItem>
              {METHOD_KEYS.map((m) => <SelectItem key={m} value={m}>{t(`bl.method.${m}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        </DataToolbar>

        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="hidden pl-4 md:table-cell">{t("bl.col.date")}</TableHead>
              <TableHead className="pl-4 md:pl-2">{t("bl.col.account")}</TableHead>
              <TableHead className="hidden sm:table-cell">{t("bl.col.plan")}</TableHead>
              <TableHead className="text-right">{t("bl.col.amount")}</TableHead>
              <TableHead className="hidden w-10 sm:table-cell"><span className="sr-only">{t("bl.col.method")}</span></TableHead>
              <TableHead className="hidden lg:table-cell">{t("bl.col.phone")}</TableHead>
              <TableHead className="pr-4 sm:pr-2">{t("common.status")}</TableHead>
              <TableHead className="hidden pr-4 xl:table-cell">{t("bl.col.receipt")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {first ? (
              Array.from({ length: 6 }, (_, i) => (
                <TableRow key={i} className="h-12 hover:bg-transparent">
                  <TableCell className="hidden pl-4 md:table-cell"><Skeleton className="h-4 w-24" /></TableCell>
                  <TableCell className="pl-4 md:pl-2"><Skeleton className="h-4 w-32" /><Skeleton className="mt-1.5 h-3 w-24" /></TableCell>
                  <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-12" /></TableCell>
                  <TableCell><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                  <TableCell className="hidden sm:table-cell"><Skeleton className="h-6 w-6 rounded-md" /></TableCell>
                  <TableCell className="hidden lg:table-cell"><Skeleton className="h-4 w-24" /></TableCell>
                  <TableCell className="pr-4 sm:pr-2"><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                  <TableCell className="hidden pr-4 xl:table-cell"><Skeleton className="h-4 w-20" /></TableCell>
                </TableRow>
              ))
            ) : items.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={COLS} className="h-32 text-center">
                  <Wallet className="mx-auto h-7 w-7 text-muted-foreground/40" />
                  <p className="mt-2 text-sm text-muted-foreground">{t("bl.empty")}</p>
                </TableCell>
              </TableRow>
            ) : items.map((p) => (
              <TableRow key={p.id} tabIndex={0} role="button" onClick={() => setOpen(p)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(p) } }}
                className={cn("h-12 cursor-pointer outline-none focus-visible:bg-accent/40", loading && "opacity-60")}>
                <TableCell className="hidden whitespace-nowrap py-1.5 pl-4 text-xs text-muted-foreground tabular-nums md:table-cell">{at(p.created_at)}</TableCell>
                <TableCell className="max-w-[8.5rem] py-1.5 pl-4 sm:max-w-[16rem] md:pl-2">
                  <div className="truncate font-medium text-foreground">{p.user_name || "—"}</div>
                  <div className="truncate text-xs text-muted-foreground">{p.user_email}</div>
                  <div className="text-[11px] text-muted-foreground tabular-nums md:hidden">{at(p.created_at)}</div>
                </TableCell>
                <TableCell className="hidden py-1.5 text-sm sm:table-cell">{t(`bl.plan.${p.plan}`)}</TableCell>
                <TableCell className="whitespace-nowrap py-1.5 text-right font-semibold tabular-nums">
                  {formatFrancs(p.amount, locale)}
                  <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] font-normal text-muted-foreground sm:hidden">
                    {t(`bl.plan.${p.plan}`)}<MethodLogo method={p.method} className="h-4 w-4 rounded" />
                  </div>
                </TableCell>
                <TableCell className="hidden py-1.5 sm:table-cell"><MethodLogo method={p.method} /></TableCell>
                <TableCell className="hidden whitespace-nowrap py-1.5 text-sm tabular-nums lg:table-cell">{p.phone}</TableCell>
                <TableCell className="py-1.5 pr-4 sm:pr-2"><PaymentStatusBadge payment={p} /></TableCell>
                <TableCell className="hidden py-1.5 pr-4 font-mono text-xs xl:table-cell">{p.receipt ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination loading={loading} page={page + 1} pageSize={pageSize} total={data?.total ?? 0}
          onPageChange={(n) => setPage(n - 1)} onPageSizeChange={(n) => { setPageSize(n); setPage(0) }} pageSizes={[25, 50, 100]} />
      </DataCard>

      <PaymentDialog payment={open} canCheck={can("billing", "edit")} onClose={() => setOpen(null)} onChecked={onChecked} />
    </>
  )
}
