"use client"

/**
 * Loading placeholders of the ARR pages (Évaluation du risque routier): the shape of what is coming —
 * map, route list, analysis (header, figures, sections), places seen on video, forms — instead of a
 * spinner, so the page does not jump when the data arrives.
 */
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** The map area while Leaflet and the tiles load. */
export function MapSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-muted/60", className)} aria-busy="true">
      <Skeleton className="absolute inset-0 rounded-none" />
      <div className="absolute left-3 top-3 space-y-1">
        <Skeleton className="h-8 w-8 bg-background/70" />
        <Skeleton className="h-8 w-8 bg-background/70" />
      </div>
    </div>
  )
}

/** The route list (left column): region titles and route rows. */
export function RouteListSkeleton() {
  return (
    <div className="space-y-4 px-3 py-3" aria-busy="true">
      {[3, 2, 2].map((n, g) => (
        <div key={g} className="space-y-2.5">
          <Skeleton className="h-3 w-28" />
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className="flex gap-2">
              <Skeleton className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** A route's analysis being loaded or computed: figures, warning band, sections table. */
export function AnalysisSkeleton({ label }: { label?: string | null }) {
  return (
    <div className="space-y-4" aria-busy="true">
      {label && <p className="text-sm text-muted-foreground">{label}</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-border bg-card p-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="h-10 w-full rounded-lg" />
      <div className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-48" />
        </div>
        <TableRowsSkeleton rows={6} cols={7} />
      </div>
    </div>
  )
}

/** Table rows (sections, frames…). */
export function TableRowsSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-border" aria-busy="true">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 px-4 py-3">
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} className={cn("h-3.5", c === 0 ? "w-8" : c === 2 ? "flex-1" : "w-16")} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** Places seen on the videos: cards with their three pictures. */
export function PlaceCardsSkeleton({ n = 3 }: { n?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
            </div>
            <Skeleton className="h-8 w-44" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((k) => <Skeleton key={k} className="aspect-video w-full" />)}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The passes of a place (video, time, picture strip). */
export function PassesSkeleton({ n = 2 }: { n?: number }) {
  return (
    <div className="space-y-2" aria-busy="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-border p-2">
          <Skeleton className="h-3 w-3/4" />
          <div className="flex gap-1.5">
            {[0, 1, 2].map((k) => <Skeleton key={k} className="h-12 w-20" />)}
          </div>
        </div>
      ))}
    </div>
  )
}

/** A form (preliminary analysis, coverage): rows of a label and a field. */
export function FormSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4" aria-busy="true">
      <Skeleton className="h-5 w-48" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <Skeleton className="h-4 w-full max-w-md" />
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
    </div>
  )
}
