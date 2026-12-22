"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { StatusBadge, type BadgeTone } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { errorText, type UserRow } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { setAccountTrial, type AccountTrial, type TrialState } from "@/lib/trial-api"

const TONE: Record<TrialState, BadgeTone> = { off: "slate", unused: "slate", open: "blue", ended: "red", unlimited: "green" }

/** Where an account stands in the free trial of the mobile app. */
export function TrialBadge({ trial }: { trial: AccountTrial }) {
  const { t } = useI18n()
  const label = trial.state === "open"
    ? (trial.days_left ? t("trial.daysLeft", { n: trial.days_left }) : t("trial.lastDay"))
    : trial.state === "unlimited" && trial.staff ? t("trial.staff") : t(`trial.state.${trial.state}`)
  return <StatusBadge tone={TONE[trial.state]}>{label}</StatusBadge>
}

/** Extra days or no limit for one account. */
export function TrialDialog({ user, onClose, onSaved }: {
  user: UserRow | null; onClose: () => void; onSaved: (trial: AccountTrial) => void
}) {
  const { t, locale } = useI18n()
  const [days, setDays] = useState("0")
  const [unlimited, setUnlimited] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (user) { setDays(String(user.trial?.extra_days ?? 0)); setUnlimited(!!user.trial?.unlimited) }
  }, [user])
  const n = Number(days)
  const valid = Number.isInteger(n) && n >= 0 && n <= 3650
  const ends = user?.trial?.ends_at
    ? new Date(user.trial.ends_at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) : null

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !valid) return
    setBusy(true)
    try {
      onSaved(await setAccountTrial(user.id, { extra_days: n, unlimited }))
      toast.success(t("trial.saved"))
      onClose()
    } catch (err) {
      toast.error(errorText(t, err, "users"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!user} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("trial.dialogTitle")}</DialogTitle>
          <DialogDescription>{user?.full_name} · {user?.email}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          {user?.trial && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <TrialBadge trial={user.trial} />
              {ends && user.trial.state !== "unlimited" && <span className="text-muted-foreground">{t("trial.endsOn", { date: ends })}</span>}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="trial-days">{t("trial.extraDays")}</Label>
            <Input id="trial-days" type="number" min={0} max={3650} step={1} value={days} disabled={unlimited}
              onChange={(e) => setDays(e.target.value)} className="w-32" />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2.5">
            <Label htmlFor="trial-unlimited">{t("trial.unlimited")}</Label>
            <Switch id="trial-unlimited" checked={unlimited} onCheckedChange={setUnlimited} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={busy || !valid}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
