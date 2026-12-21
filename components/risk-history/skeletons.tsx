import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** Placeholders of the Risk history & trends screen, in the shape of what they stand for. */

const BARS = [38, 52, 44, 68, 60, 82, 74, 58, 88, 70, 48, 64]

export function ChartSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex h-72 items-end gap-2 border-b border-border pb-px", className)} aria-hidden>
      {BARS.map((h, i) => <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${h}%` }} />)}
    </div>
  )
}

export function GridSkeleton() {
  return (
    <div className="grid h-72 grid-rows-7 gap-1.5" aria-hidden>
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="flex items-stretch gap-2"><Skeleton className="w-8" /><Skeleton className="flex-1" /></div>
      ))}
    </div>
  )
}

/** Rows of a list or a table: a name, a line under it, a figure on the right. */
export function RowsSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("divide-y divide-border", className)} aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-2.5">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5" style={{ width: `${70 - (i % 3) * 14}%` }} />
            <Skeleton className="h-3" style={{ width: `${48 - (i % 2) * 12}%` }} />
          </div>
          <Skeleton className="h-6 w-12 rounded-full" />
        </div>
      ))}
    </div>
  )
}

export function BarsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-1" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-1.5">
          <div className="flex justify-between"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-10" /></div>
          <Skeleton className="h-2" style={{ width: `${92 - i * 22}%` }} />
        </div>
      ))}
    </div>
  )
}

/** The whole screen, before the address is read. */
export function RiskHistorySkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-20 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[4.5rem] rounded-xl" />)}</div>
      <div className="grid gap-4 xl:grid-cols-5">
        <Skeleton className="h-[30rem] rounded-xl xl:col-span-3" /><Skeleton className="h-[30rem] rounded-xl xl:col-span-2" />
      </div>
    </div>
  )
}
