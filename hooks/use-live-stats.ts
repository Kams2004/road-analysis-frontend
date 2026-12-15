"use client"

/**
 * The counters of the frame (GET /stats/): pending validations, running jobs, missing event files.
 * One request every 30 s for the menu and the top bar together, none while the tab is hidden.
 */
import { useEffect, useState } from "react"
import { usePolling } from "@/hooks/use-polling"

export interface LiveStats { pending_validations: number; active_jobs: number; event_alerts: any[] }

let last: LiveStats | null = null
let asking: Promise<void> | null = null
let askedAt = 0
const listeners = new Set<(s: LiveStats | null) => void>()

function ask() {
  if (asking || Date.now() - askedAt < 5_000) return         // the menu and the top bar ask together
  askedAt = Date.now()
  asking = fetch("/api/proxy/stats", { cache: "no-cache" })
    .then(async (res) => {
      if (!res.ok) return
      const d = await res.json()
      last = {
        pending_validations: Number(d.pending_validations ?? 0), active_jobs: Number(d.active_jobs ?? 0),
        event_alerts: Array.isArray(d.event_alerts) ? d.event_alerts : [],
      }
      listeners.forEach((l) => l(last))
    })
    .catch(() => { /* counters are a nice-to-have: the last ones stay */ })
    .finally(() => { asking = null })
}

export function useLiveStats(enabled: boolean): LiveStats | null {
  const [stats, setStats] = useState(last)
  useEffect(() => {
    if (!enabled) return
    listeners.add(setStats)
    ask()
    return () => { listeners.delete(setStats) }
  }, [enabled])
  usePolling(ask, enabled ? 30_000 : null)
  return enabled ? stats : null
}
