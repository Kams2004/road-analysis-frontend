/**
 * Speed limits registered by hand on road sections (backend m03_maps, /speed-sections): the list compared
 * with our own signs, the switch that takes a section out of the mobile app, and the reading of the source.
 */
import { request } from "@/lib/auth-api"

const P = "/api/proxy/speed-sections"
const json = (method: string, body?: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}),
})

export interface SectionSign { id: string; limit_kmh: number; latitude: number; longitude: number; after_m: number }

export interface SpeedSection {
  id: string
  name: string
  limit_kmh: number
  /** No alarm up to this speed (limit + tolerance). */
  alert_above_kmh: number
  direction: "both" | "forward" | "backward"
  polyline: string
  length_m: number
  enabled: boolean
  enabled_by: string | null
  enabled_at: string | null
  /** Our accepted signs on it: one with the same limit, only other limits, or none. */
  status: "same" | "different" | "none"
  signs: SectionSign[]
  /** Phones whose driver said the limit is wrong. */
  reports: number
}

export interface SectionsSync {
  at: string | null
  ok: boolean | null
  error: string | null
  added: number | null
  changed: number | null
  removed: number | null
}

export interface SectionsReview { configured: boolean; last_sync: SectionsSync | null; sections: SpeedSection[] }

export const reviewSpeedSections = () => request<SectionsReview>(`${P}/review`)
export const switchSpeedSection = (id: string, enabled: boolean) =>
  request<void>(`${P}/${encodeURIComponent(id)}`, json("PATCH", { enabled }))
export const syncSpeedSections = () => request<SectionsSync>(`${P}/sync`, json("POST"))
