import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

const SPOTS = [[20, 36, 34], [36, 58, 44], [48, 28, 28], [60, 48, 52], [70, 70, 32], [82, 34, 38], [28, 76, 28]] as const

/** Where the marks of a map will come: grey pulsing discs (squares for a grid) until they are known. */
export function MapSkeleton({ label, square, className }: { label: string; square?: boolean; className?: string }) {
  return (
    <div className={cn("pointer-events-none absolute inset-0 z-[500]", className)} role="status">
      {SPOTS.map(([x, y, size], i) => (
        <span key={i} aria-hidden className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size }}>
          <span className={cn("block size-full animate-pulse border-4 border-white/70 bg-slate-500/70 shadow-sm motion-reduce:animate-none", square ? "rounded-md" : "rounded-full")}
            style={{ animationDelay: `${i * 120}ms` }} />
        </span>
      ))}
      <span className="absolute bottom-7 right-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-card/95 px-3 py-1 text-xs text-muted-foreground shadow">
        <Loader2 className="h-3 w-3 animate-spin" />{label}
      </span>
    </div>
  )
}
