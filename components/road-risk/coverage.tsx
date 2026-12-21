"use client"

/**
 * "What we measure": every criterion of the ARR data sheet and how the platform fills it today
 * (measured / when data exists / with pothole v2 / to build / field survey), the potholes and
 * degraded-road roadmap, and the state of the OpenStreetMap extract.
 */
import { useState } from "react"
import { CheckCircle2, Clock, Hammer, Loader2, Map as MapIcon, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { InfoTip } from "@/components/info-tip"
import { Button } from "@/components/ui/button"
import { errorText } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { arrApi, type Catalogue, type CriterionStatus, type OsmStatus } from "@/lib/road-risk-api"
import { STATUS_STYLE } from "./section-grid"

const ORDER: CriterionStatus[] = ["auto", "partial", "v2", "todo", "survey"]

export function Coverage({ catalogue, canRefresh, onOsm }: {
  catalogue: Catalogue
  canRefresh: boolean
  onOsm: (s: OsmStatus) => void
}) {
  const { t, locale } = useI18n()
  const [busy, setBusy] = useState(false)
  const counts = Object.fromEntries(ORDER.map((s) => [s, catalogue.criteria.filter((c) => c.status === s).length]))
  const osm = catalogue.osm
  const meta = osm.meta

  const refresh = async () => {
    setBusy(true)
    try {
      onOsm(await arrApi.osmRefresh())
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <section className="rounded-xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-4 py-3">
          <h2 className="flex items-center gap-1 text-sm font-semibold">{t("arr.cov.title")}<InfoTip>{t("arr.cov.intro")}</InfoTip></h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ORDER.map((s) => (
              <span key={s} className={cn("rounded px-2 py-0.5 text-xs font-medium", STATUS_STYLE[s])}>
                {t(`arr.status.${s}`)} · {counts[s]}
              </span>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">{t("arr.cov.col.criterion")}</th>
                <th className="px-2 py-2 font-medium">{t("arr.cov.col.status")}</th>
                <th className="px-4 py-2 font-medium">{t("arr.cov.col.source")}</th>
              </tr>
            </thead>
            <tbody>
              {catalogue.categories.map((cat) => (
                <FragmentRows key={cat.key} title={cat.label}>
                  {catalogue.criteria.filter((c) => c.category === cat.key).map((c) => (
                    <tr key={c.key} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-1.5">
                        {c.label}
                        {c.in_annex3 && <span className="ml-1.5 rounded bg-primary/10 px-1 text-[11px] font-medium text-primary">{t("arr.cov.grid")}</span>}
                      </td>
                      <td className="px-2 py-1.5">
                        <span className={cn("whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium", STATUS_STYLE[c.status])}>
                          {t(`arr.status.${c.status}`)}
                        </span>
                      </td>
                      <td className="px-4 py-1.5 text-xs text-muted-foreground">{c.source || "—"}</td>
                    </tr>
                  ))}
                </FragmentRows>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="space-y-4">
        <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <h2 className="text-sm font-semibold">{t("arr.pot.title")}</h2>
          <Block icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />} title={t("arr.pot.now")}
                 items={[t("arr.pot.now1", { n: catalogue.hazards.potholes }), t("arr.pot.now2"), t("arr.pot.now3")]} />
          <Block icon={<Clock className="h-4 w-4 text-violet-600" />} title={t("arr.pot.v2")} items={[t("arr.pot.v2a")]} />
          <Block icon={<Hammer className="h-4 w-4 text-amber-600" />} title={t("arr.pot.todo")}
                 items={[t("arr.pot.todo1"), t("arr.pot.todo2"), t("arr.pot.todo3")]} />
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <h2 className="text-sm font-semibold">{t("arr.next.title")}</h2>
          <Block icon={<Hammer className="h-4 w-4 text-amber-600" />} title=""
                 items={[t("arr.next.dem"), t("arr.next.traffic"), t("arr.next.mobile")]} />
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><MapIcon className="h-4 w-4" />{t("arr.osm.title")}</h2>
          <p className="mt-2 text-sm">
            {osm.running ? (
              <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{t("arr.osm.running")}</span>
            ) : osm.available && meta ? (
              t("arr.osm.ready", {
                date: meta.source_date ? new Date(meta.source_date).toLocaleDateString(locale) : "?",
                ways: Number(meta.ways ?? 0).toLocaleString(locale),
                junctions: Number(meta.junctions ?? 0).toLocaleString(locale),
              })
            ) : (
              <span className="text-amber-700 dark:text-amber-400">{t("arr.osm.missing")}</span>
            )}
          </p>
          {osm.error && <p className="mt-1 text-xs text-destructive">{t("arr.osm.error", { error: osm.error })}</p>}
          {canRefresh && osm.pbf && (
            <Button variant="outline" size="sm" className="mt-3 gap-1.5" disabled={busy || osm.running} onClick={refresh}>
              <RefreshCw className={cn("h-3.5 w-3.5", (busy || osm.running) && "animate-spin")} />{t("arr.osm.refresh")}
            </Button>
          )}
        </section>
      </div>
    </div>
  )
}

function FragmentRows({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <tr className="bg-muted/40">
        <td colSpan={3} className="px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</td>
      </tr>
      {children}
    </>
  )
}

function Block({ icon, title, items }: { icon: React.ReactNode; title: string; items: string[] }) {
  return (
    <div className="mt-3">
      {title && <h3 className="flex items-center gap-1.5 text-xs font-semibold">{icon}{title}</h3>}
      <ul className={cn("space-y-1 text-xs text-muted-foreground", title ? "mt-1.5 pl-5" : "")}>
        {items.map((x) => (
          <li key={x} className={cn(!title && "flex gap-1.5")}>{!title && icon}<span>{x}</span></li>
        ))}
      </ul>
    </div>
  )
}
