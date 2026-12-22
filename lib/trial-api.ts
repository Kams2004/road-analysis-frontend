/** Free trial of the mobile app (backend /trial and the `trial` settings section). */
import { request } from "@/lib/auth-api"

const P = "/api/proxy"

export type TrialState = "off" | "open" | "ended" | "unlimited" | "unused"

/** Settings → Mobile app → Trial. `started_at` is set by the server the first time it is switched on. */
export interface TrialSettings {
  enabled: boolean
  days: number
  started_at: string | null
  contact_email: string
}

export interface AccountTrial {
  state: TrialState
  started_at: string | null
  ends_at: string | null
  /** Whole days left; 0 on the last day. */
  days_left: number | null
  extra_days: number
  unlimited: boolean
  staff: boolean
}

export const setAccountTrial = (userId: string, body: { extra_days: number; unlimited: boolean }) =>
  request<AccountTrial>(`${P}/trial/accounts/${userId}`, { method: "PUT", body: JSON.stringify(body) })
