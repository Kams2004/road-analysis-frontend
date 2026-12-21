"use client"

/** §4 preliminary analysis: 12 data rated 1 / 2 / 4, total ÷ 48 → level A / B / C. */
import { FormSkeleton } from "./skeletons"
import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { InfoTip } from "@/components/info-tip"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { errorText } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { arrApi, type Catalogue, type Preliminary } from "@/lib/road-risk-api"
import { RISK_FILL } from "@/lib/risk"

// A moderate, B medium, C high: the shared risk chips (lib/risk.ts), AA text on every fill
const LEVEL_CHIP: Record<string, string> = { A: RISK_FILL[1], B: RISK_FILL[2], C: RISK_FILL[4] }

export function PreliminaryForm({ catalogue, canEdit }: { catalogue: Catalogue; canEdit: boolean }) {
  const { t } = useI18n()
  const [data, setData] = useState<Preliminary | null>(null)
  const [values, setValues] = useState<Record<string, number>>({})
  const [entity, setEntity] = useState("")
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    arrApi.preliminary().then((p) => {
      setData(p)
      setValues(p.values ?? {})
      setEntity(p.entity ?? "")
      setNotes(p.notes ?? "")
    }).catch((e) => toast.error(errorText(t, e, "arr")))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const total = Object.values(values).reduce((a, b) => a + b, 0)
  const rated = Object.keys(values).length
  const pct = total / 48
  const level = rated === catalogue.preliminary.length ? (pct >= 0.6 ? "C" : pct >= 0.4 ? "B" : "A") : null

  const save = async () => {
    setSaving(true)
    try {
      const p = await arrApi.savePreliminary({ entity: entity.trim() || null, values, notes: notes.trim() || null })
      setData(p)
      toast.success(t("arr.saved"))
    } catch (e) {
      toast.error(errorText(t, e, "arr"))
    } finally {
      setSaving(false)
    }
  }

  if (!data) return <FormSkeleton rows={8} />

  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="max-w-3xl">
          <h2 className="flex items-center gap-1 text-sm font-semibold">{t("arr.pre.title")}<InfoTip>{t("arr.pre.intro")}</InfoTip></h2>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold tabular-nums">{t("arr.pre.score", { total, pct: `${(pct * 100).toFixed(1)} %` })}</div>
          {level ? (
            <span className="inline-flex items-center gap-1.5 text-sm">
              <span className={cn("rounded px-1.5 text-xs font-bold", LEVEL_CHIP[level])}>{level}</span>
              {t("arr.pre.level", { level, label: catalogue.preliminary_levels[level] })}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">{t("arr.pre.incomplete", { n: rated, of: catalogue.preliminary.length })}</span>
          )}
        </div>
      </div>
      <div className="space-y-4 px-4 py-4">
        <div className="max-w-md space-y-1.5">
          <Label htmlFor="pre-entity">{t("arr.pre.entity")}</Label>
          <Input id="pre-entity" value={entity} onChange={(e) => setEntity(e.target.value)} disabled={!canEdit} placeholder="TOTAL Cameroun SA" />
        </div>
        <div className="divide-y divide-border rounded-lg border border-border">
          {catalogue.preliminary.map((d) => (
            <div key={d.key} className="grid gap-2 px-3 py-2 md:grid-cols-[minmax(0,18rem)_1fr] md:items-center">
              <span className="text-sm">{d.label}</span>
              <div className="flex flex-wrap gap-1.5">
                {d.options.map((o) => {
                  const on = values[d.key] === o.score
                  return (
                    <button key={o.score} type="button" disabled={!canEdit}
                            onClick={() => setValues((v) => {
                              const next = { ...v }
                              if (on) delete next[d.key]
                              else next[d.key] = o.score
                              return next
                            })}
                            className={cn("rounded-md border px-2.5 py-1 text-xs transition-colors",
                              on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted",
                              !canEdit && "cursor-default")}>
                      {o.label} <span className="opacity-70">({o.score})</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pre-notes">{t("arr.pre.notes")}</Label>
          <Textarea id="pre-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
        </div>
        {canEdit && (
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("arr.save")}
          </Button>
        )}
      </div>
    </section>
  )
}
