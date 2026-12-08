"use client"

/**
 * Jobs page → job detail: the road analysis of this video (ARR module) — whether it ran, how (with
 * the video's pictures or from positions only), what it found, and a button to run it again (the video
 * is downloaded again from its cloud source when possible).
 */
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Loader2, RefreshCw, Route } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/components/auth-provider"
import { parseUtc } from "@/components/dashboard/types"
import { errorText } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { arrApi, type RoadRun } from "@/lib/road-risk-api"

const TONE: Record<string, string> = {
  done: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  running: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  queued: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  pending: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
  failed: "bg-red-500/10 text-red-700 dark:text-red-400",
  off: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
  not_run: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
}

export function JobRoadAnalysis({ jobId, jobStatus }: { jobId: string; jobStatus: string }) {
  const { t, locale } = useI18n()
  const { can } = useAuth()
  const [run, setRun] = useState<RoadRun | null>(null)
  const [busy, setBusy] = useState(false)
  const visible = can("road_risk", "view")
  const canRun = can("road_risk", "edit") && jobStatus === "done"

  const load = useCallback(() => arrApi.jobRoad(jobId).then(setRun).catch(() => setRun(null)), [jobId])
  useEffect(() => { if (visible) load() }, [visible, load, jobStatus])
  useEffect(() => {
    if (!run || !["queued", "running"].includes(run.status)) return
    const h = setTimeout(load, 5000)
    return () => clearTimeout(h)
  }, [run, load])

  if (!visible || !run) return null
  const c = run.counts ?? {}
  const start = async () => {
    setBusy(true)
    try {
      setRun(await arrApi.jobRoadRun(jobId))
      toast.success(t("arr.run.queued"))
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Route className="h-4 w-4" />{t("arr.run.title")}</h3>
      <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("rounded px-2 py-0.5 text-xs font-medium", TONE[run.status] ?? TONE.pending)}>
            {["queued", "running"].includes(run.status) && <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />}
            {t(`arr.run.status.${run.status}`)}
          </span>
          {run.mode && <span className="text-xs text-muted-foreground">{t(`arr.run.mode.${run.mode}`)}</span>}
          {run.finished_at && (
            <span className="text-xs text-muted-foreground">
              {parseUtc(run.finished_at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}
              {run.requested_by ? ` · ${run.requested_by}` : ""}
            </span>
          )}
        </div>
        {run.status === "not_run" && <p className="text-xs text-muted-foreground">{t("arr.run.notRunHint")}</p>}
        {run.status === "off" && <p className="text-xs text-muted-foreground">{t("arr.run.offHint")}</p>}
        {run.status === "done" && (
          <p className="text-xs">
            {t("arr.run.counts", {
              bends: c.bend ?? 0, sharp: c.sharp ?? 0, series: c.series ?? 0, bridges: c.bridge_after_bend ?? 0,
              views: c.view ?? 0, frames: c.frames ?? 0,
            })}
            {run.matched && run.matched !== "osrm" && <span className="text-muted-foreground"> · {t(`arr.run.matched.${run.matched}`)}</span>}
          </p>
        )}
        {run.error && <p className="break-words text-xs text-destructive">{run.error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {canRun && !["queued", "running"].includes(run.status) && (
            <Button size="sm" variant="outline" className="gap-1" disabled={busy} onClick={start}>
              <RefreshCw className={cn("h-3.5 w-3.5", busy && "animate-spin")} />
              {run.status === "done" || run.status === "failed" ? t("arr.run.again") : t("arr.run.start")}
            </Button>
          )}
          {canRun && (
            <span className="text-xs text-muted-foreground">
              {run.video_available ? t("arr.run.withVideo") : t("arr.run.positionsOnly")}
            </span>
          )}
          {run.status === "done" && (
            <Link href="/road-risk?tab=observed" className="text-xs text-primary hover:underline">{t("arr.run.see")}</Link>
          )}
        </div>
      </div>
    </div>
  )
}
