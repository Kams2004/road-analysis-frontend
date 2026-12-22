"use client"

/** Small pieces of the mobile app's paid access, shared by Settings, Subscriptions and Users. */
import { useState } from "react"
import { Loader2, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { StatusBadge, type BadgeTone } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { errorText } from "@/lib/auth-api"
import {
  checkPayment, formatFrancs,
  type AccountSubscription, type AdminPayment, type MethodState, type PayMethod, type Payment, type PaymentStatus,
} from "@/lib/billing-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const STATUS_TONE: Record<PaymentStatus, BadgeTone> = { pending: "orange", successful: "green", failed: "red" }

/** The operator's logo (public/pay). */
export function MethodLogo({ method, className }: { method: PayMethod; className?: string }) {
  const { t } = useI18n()
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/pay/${method}.png`} alt={t(`bl.method.${method}`)} title={t(`bl.method.${method}`)}
         className={cn("h-6 w-6 shrink-0 rounded-md object-cover ring-1 ring-border", className)} />
  )
}

/** Translated reason of a failed payment, or the server's word when unknown. */
export function useReasonLabel() {
  const { t } = useI18n()
  return (reason: string | null) => {
    if (!reason) return null
    const k = `bl.reason.${reason}`
    const s = t(k)
    return s === k ? reason : s
  }
}

export function PaymentStatusBadge({ payment }: { payment: Pick<Payment, "status" | "reason"> }) {
  const { t } = useI18n()
  const reason = useReasonLabel()(payment.status === "failed" ? payment.reason : null)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <StatusBadge tone={STATUS_TONE[payment.status]}>{t(`bl.status.${payment.status}`)}</StatusBadge>
      {reason && <span className="text-xs text-muted-foreground">{reason}</span>}
    </span>
  )
}

/** Whether the server can take payments by this method: simulated, ready, or its credentials are missing. */
export function MethodStateBadge({ state }: { state: MethodState }) {
  const { t } = useI18n()
  const [tone, key]: [BadgeTone, string] = state.simulated ? ["blue", "simulated"]
    : state.configured ? ["green", "configured"] : ["orange", "missing"]
  return <StatusBadge tone={tone}>{t(`bl.methodState.${key}`)}</StatusBadge>
}

/** "Subscribed until 12 Jan 2027" for an account whose paid access has not ended. */
export function SubscriptionBadge({ sub, stacked }: { sub: AccountSubscription; stacked?: boolean }) {
  const { t, locale } = useI18n()
  const date = new Date(sub.paid_until).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })
  // stacked: the date on a second line, for narrow table columns
  if (stacked) {
    return (
      <>
        <StatusBadge tone="green">{t("bl.subscribed")}</StatusBadge>
        <div className="mt-0.5 text-xs text-muted-foreground">{t("bl.until", { date })}</div>
      </>
    )
  }
  return <StatusBadge tone="green">{t("bl.subscribedUntil", { date })}</StatusBadge>
}

function Row({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-3 border-b border-border/60 py-1.5 last:border-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 break-words text-sm text-foreground", mono && "font-mono text-xs")}>{children ?? "—"}</dd>
    </div>
  )
}

/** Everything known of one payment; "Check now" asks the operator again while it is pending. */
export function PaymentDialog({ payment, canCheck, onClose, onChecked }: {
  payment: AdminPayment | null
  canCheck: boolean
  onClose: () => void
  onChecked: (next: Payment) => void
}) {
  const { t, locale } = useI18n()
  const [busy, setBusy] = useState(false)
  const at = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : null)
  const p = payment

  const check = async () => {
    if (!p) return
    setBusy(true)
    try {
      const next = await checkPayment(p.id)
      onChecked(next)
      if (next.status === "successful") toast.success(t("bl.checked.successful"))
      else if (next.status === "failed") toast.error(t("bl.checked.failed"))
      else toast.info(t("bl.checked.pending"))
    } catch (err) {
      toast.error(errorText(t, err, "bl"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!p} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {p && <MethodLogo method={p.method} className="h-7 w-7" />}
            {p ? formatFrancs(p.amount, locale) : ""}
            {p && <PaymentStatusBadge payment={p} />}
          </DialogTitle>
          <DialogDescription>{p ? [p.user_name, p.user_email].filter(Boolean).join(" · ") : ""}</DialogDescription>
        </DialogHeader>
        {p && (
          <dl className="text-sm">
            <Row label={t("bl.col.plan")}>{t(`bl.plan.${p.plan}`)} · {t("bl.days", { n: p.days })}</Row>
            <Row label={t("bl.col.method")}>{t(`bl.method.${p.method}`)}</Row>
            <Row label={t("bl.col.phone")}><span className="whitespace-nowrap tabular-nums">{p.phone}</span></Row>
            <Row label={t("bl.col.receipt")} mono>{p.receipt}</Row>
            {p.simulated && <Row label={t("bl.detail.simulated")}>{t("common.yes")}</Row>}
            <Row label={t("bl.detail.created")}>{at(p.created_at)}</Row>
            <Row label={t("bl.detail.paid")}>{at(p.paid_at)}</Row>
            <Row label={t("bl.detail.periodStart")}>{at(p.period_start)}</Row>
            <Row label={t("bl.detail.periodEnd")}>{at(p.period_end)}</Row>
            <Row label={t("bl.detail.checked")}>{at(p.checked_at)}</Row>
            <Row label={t("bl.detail.providerRef")} mono>{p.provider_ref}</Row>
            <Row label={t("bl.detail.providerTxn")} mono>{p.provider_txn}</Row>
            <Row label={t("bl.detail.providerSaid")} mono>{p.provider_said}</Row>
            <Row label={t("bl.detail.appVersion")}>{p.app_version}</Row>
            <Row label={t("bl.detail.id")} mono>{p.id}</Row>
          </dl>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>{t("common.close")}</Button>
          {p?.status === "pending" && canCheck && (
            <Button type="button" onClick={check} disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              {t("bl.check")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
