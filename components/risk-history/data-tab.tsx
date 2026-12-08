"use client"

/**
 * Data & method tab of Risk history & trends: what the figures rest on — how far the event files are
 * imported, the import history, how the risk score is computed and the rules of the exception
 * statistics. Everything that used to sit as small print under the charts.
 */
import { useEffect, useState } from "react"
import { ShieldCheck } from "lucide-react"
import { Panel, EmptyState } from "@/components/dashboard/panel"
import { DataCompleteness, useDates } from "@/components/exception-patterns/shared"
import { MethodologyPanel } from "@/components/exception-patterns/methodology"
import { getHistImports, type HistOverview, type ImportBatch } from "@/lib/exception-patterns-api"
import { useI18n } from "@/lib/i18n"

export function DataTab({ canRisk, canXp, overview, onSaved }: {
  canRisk: boolean
  canXp: boolean
  overview: HistOverview | null
  onSaved: () => void
}) {
  const { t, locale } = useI18n()
  const { date, dateTime } = useDates()
  const [imports, setImports] = useState<ImportBatch[] | null>(null)
  useEffect(() => {
    if (canRisk) getHistImports().then(setImports).catch(() => setImports([]))
  }, [canRisk])

  return (
    <>
      <Panel title={t("rh.data.status")}>
        <div className="space-y-2 text-sm">
          {canXp && <DataCompleteness />}
          {overview && (
            <p className="text-foreground">
              {t("rh.data.period", {
                from: date(overview.first_event_at), to: date(overview.last_event_at),
                imp: overview.last_import_at ? dateTime(overview.last_import_at) : "—",
              })}
              {Object.keys(overview.sources).length > 0 && (
                <span className="text-muted-foreground">
                  {" · "}{t("hist.m4.sources")} : {Object.entries(overview.sources).map(([k, v]) => `${k} (${v.toLocaleString(locale)})`).join(", ")}
                </span>
              )}
            </p>
          )}
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />{t("xp.anonymous")}
          </p>
        </div>
      </Panel>

      {canRisk && (
        <Panel title={t("rh.data.riskMethod")} className="mt-4">
          <div className="max-w-[75ch] space-y-2 text-sm leading-relaxed text-foreground">
            {overview && (
              <p>
                {t("hist.m4.method", {
                  w: Object.entries(overview.weights).map(([k, v]) => `${t(`dash.hist.type.${k}`)} ${v}`).join(", "),
                  sat: overview.saturation_weight,
                })}
              </p>
            )}
            <p className="text-muted-foreground">{t("dash.hist.coverage")}</p>
          </div>
        </Panel>
      )}

      {canRisk && (
        <Panel title={t("hist.m4.imports")} className="mt-4" bodyClassName="pb-2">
          {!imports || imports.length === 0 ? (
            <EmptyState>{imports ? t("hist.m4.importsEmpty") : ""}</EmptyState>
          ) : (
            <div className="-mx-4 max-h-[26rem] overflow-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-y border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-2 font-medium">{t("hist.m4.importedAt")}</th>
                    <th className="px-2 py-2 font-medium">{t("xp.col.source")}</th>
                    <th className="px-2 py-2 text-right font-medium">{t("dash.hist.col.events")}</th>
                    <th className="px-2 py-2 font-medium">{t("hist.route.period")}</th>
                    <th className="px-4 py-2 font-medium">{t("hist.m4.types")}</th>
                  </tr>
                </thead>
                <tbody>
                  {imports.map((b, i) => (
                    <tr key={`${b.source}-${b.imported_at}-${i}`} className="border-b border-border last:border-0">
                      <td className="whitespace-nowrap px-4 py-2 text-xs">{b.imported_at ? dateTime(b.imported_at) : "—"}</td>
                      <td className="px-2 py-2 text-xs">{b.source}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{b.events.toLocaleString(locale)}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-xs text-muted-foreground">{date(b.first_event_at)} → {date(b.last_event_at)}</td>
                      <td className="px-4 py-2 text-xs text-muted-foreground">
                        {Object.entries(b.by_type).map(([k, v]) => `${t(`dash.hist.type.${k}`)} ${v}`).join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {canXp && <MethodologyPanel onSaved={onSaved} />}
    </>
  )
}
