/** Paid access to the mobile app (backend /billing and the `billing` settings section). */
import { request } from "@/lib/auth-api"

const P = "/api/proxy"

export const PLAN_KEYS = ["day", "month", "year"] as const
export type PlanKey = (typeof PLAN_KEYS)[number]
export const METHOD_KEYS = ["mtn", "orange"] as const
export type PayMethod = (typeof METHOD_KEYS)[number]
export type PaymentStatus = "pending" | "successful" | "failed"
export type FailReason = "refused" | "expired" | "unreachable" | "rejected"

/** Settings → Mobile app → Subscriptions. The operators' credentials stay in the server's environment. */
export interface PlanSettings {
  price: number
  days: number
  enabled: boolean
}

export interface BillingSettings {
  enabled: boolean
  currency: string
  day: PlanSettings
  month: PlanSettings
  year: PlanSettings
  mtn_enabled: boolean
  orange_enabled: boolean
}

/** What an account paid for the mobile app (users list and detail). */
export interface AccountSubscription {
  paid_until: string
  plan: PlanKey
  active: boolean
}

export interface MethodState {
  key: PayMethod
  label: string
  /** Offered in the console settings. */
  enabled: boolean
  /** The operator's credentials are set on the server. */
  configured: boolean
  simulated: boolean
}

export interface BillingSummary {
  phones_in_trial: number
  subscribers: number
  /** Paid this calendar month (UTC), simulated payments left out. */
  revenue_month: number
  payments_month: number
  pending: number
  currency: string
  methods: MethodState[]
  simulated: boolean
}

export interface Payment {
  id: string
  plan: PlanKey
  days: number
  amount: number
  currency: string
  method: PayMethod
  /** Masked: 6 •• •• 12 34. */
  phone: string
  status: PaymentStatus
  reason: FailReason | string | null
  receipt: string | null
  simulated: boolean
  created_at: string
  paid_at: string | null
  period_start: string | null
  period_end: string | null
}

export interface AdminPayment extends Payment {
  user_id: string
  user_email: string | null
  user_name: string | null
  provider_ref: string | null
  provider_txn: string | null
  provider_said: string | null
  checked_at: string | null
  app_version: string | null
}

export interface AdminPayments {
  items: AdminPayment[]
  total: number
}

export const getBillingSummary = () => request<BillingSummary>(`${P}/billing/admin/summary`)

export const listPayments = (q: { status?: string; method?: string; q?: string; limit: number; offset: number }) => {
  const p = new URLSearchParams()
  Object.entries(q).forEach(([k, v]) => { if (v !== undefined && v !== "" && v !== "all") p.set(k, String(v)) })
  return request<AdminPayments>(`${P}/billing/admin/payments?${p}`)
}

export const checkPayment = (id: string) =>
  request<Payment>(`${P}/billing/admin/payments/${encodeURIComponent(id)}/check`, { method: "POST" })

/** "12 500 F" — whole francs, the locale's digit grouping, a non-breaking space before the unit. */
export const formatFrancs = (n: number, locale: string) => `${Math.round(n).toLocaleString(locale)}\u00a0F`
