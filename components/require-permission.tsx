"use client"

import { ShieldAlert, Loader2 } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { useT } from "@/lib/i18n"
import type { Action } from "@/lib/auth-api"

/**
 * Renders children only when the signed-in user holds `module:action` — for a list of modules, on at
 * least one of them (a page that joins two modules shows each part according to its own right).
 * Pages wrap their content in it so a typed URL shows a clear message rather
 * than a half-broken screen of 403s. The backend enforces the same rule.
 */
export function RequirePermission({
  module,
  action = "view",
  children,
}: {
  module: string | string[]
  action?: Action
  children: React.ReactNode
}) {
  const { user, loading, can } = useAuth()
  const t = useT()

  if (loading || !user) {
    // Page-shaped placeholder (title, cards, main panel) while the profile loads.
    return (
      <div className="late-placeholder space-y-6 px-4 py-6 sm:px-6 lg:px-8" aria-busy>
        <div className="space-y-2">
          <div className="h-7 w-64 max-w-full animate-pulse rounded bg-muted" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted/70" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl border border-border bg-muted/40" />)}
        </div>
        <div className="flex h-[45vh] items-center justify-center rounded-xl border border-border bg-muted/30 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      </div>
    )
  }
  if (![module].flat().some((m) => can(m, action))) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center text-muted-foreground">
        <ShieldAlert className="h-10 w-10 text-destructive" />
        <p className="text-sm">{t("common.noPermission")}</p>
      </div>
    )
  }
  return <>{children}</>
}
