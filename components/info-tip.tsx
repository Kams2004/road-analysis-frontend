"use client"

import { Info } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** An explanation kept out of the page: a small "i" beside a title, its text on click. */
export function InfoTip({ children, className }: { children: React.ReactNode; className?: string }) {
  const { t } = useI18n()
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={t("ui.moreInfo")} title={t("ui.moreInfo")}
          className={cn("relative inline-flex size-5 shrink-0 items-center justify-center rounded-full align-middle text-muted-foreground after:absolute after:-inset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring", className)}>
          <Info className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] text-xs font-normal leading-relaxed text-muted-foreground">{children}</PopoverContent>
    </Popover>
  )
}
