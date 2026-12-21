"use client"

import Link from "next/link"
import { ChevronRight, FileText } from "lucide-react"
import { StatusBadge, type BadgeTone } from "@/components/status-badge"
import { useI18n } from "@/lib/i18n"
import { LEGAL_KINDS, type LegalStatus } from "@/lib/legal-api"

const TONE: Record<LegalStatus, BadgeTone> = { accepted: "green", outdated: "amber", withdrawn: "red", none: "slate" }

/** Whether someone validated the legal texts of the mobile app. */
export function LegalBadge({ status }: { status: LegalStatus }) {
  const { t } = useI18n()
  return <StatusBadge tone={TONE[status]}>{t(`lg.status.${status}`)}</StatusBadge>
}

/** Links to the three texts (public pages). */
export function LegalLinks() {
  const { t } = useI18n()
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {LEGAL_KINDS.map((k) => (
        <li key={k}>
          <Link href={`/legal/${k}`} target="_blank"
            className="flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted/50">
            <FileText className="h-4 w-4 shrink-0 text-primary" />
            <span className="flex-1">{t(`lg.name.${k}`)}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
