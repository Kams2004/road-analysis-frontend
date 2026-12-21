/** Legal texts of the mobile app and who validated them (backend /legal). */
import { request } from "@/lib/auth-api"

const P = "/api/proxy"

export const LEGAL_KINDS = ["terms", "privacy", "data_consent"] as const
export type LegalKind = (typeof LEGAL_KINDS)[number]
export type LegalLang = "fr" | "en"
export type LegalStatus = "accepted" | "outdated" | "withdrawn" | "none"

export interface LegalDocument {
  kind: LegalKind
  version: string
  texts: Record<LegalLang, { title: string; blocks: ["h" | "p" | "li", string][] }>
}
export interface LegalSummary {
  status: LegalStatus
  at: string | null
  documents: { document: LegalKind; version: string; language: string; accepted_at: string; withdrawn_at: string | null }[]
}
export interface LegalSubject extends LegalSummary {
  device_id: string
  user: { id: string; full_name: string; email: string } | null
  app_version: string | null
  platform: string | null
  os_version: string | null
  device_model: string | null
}
export interface LegalSubjects {
  total: number
  counts: { accepted: number; outdated: number; withdrawn: number; accounts_without: number }
  versions: Record<LegalKind, string>
  items: LegalSubject[]
}

export const getLegalDocument = (kind: LegalKind) => request<LegalDocument>(`${P}/legal/documents/${kind}`)
export const getMyLegal = () => request<LegalSummary>(`${P}/legal/acceptances/me`)
export const listLegal = (q: { search?: string; status?: string; who?: string; skip?: number; limit?: number }) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "" && v !== "all") p.set(k, String(v))
  return request<LegalSubjects>(`${P}/legal/acceptances?${p}`)
}
