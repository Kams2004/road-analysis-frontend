import { cn } from "@/lib/utils"

/**
 * The charter's double wave line: a thick stroke over a thin red one, stretched to the width of
 * its box. Colours come from `--wave-1` / `--wave-2` (indigo over red on light surfaces).
 * `swell` adds the filled shape under the line, in the given CSS colour, so a photo above it
 * ends on the wave instead of a straight edge. `onDark` draws the upper stroke in the logo's
 * sky blue, for the indigo rail and for photos.
 */
export function WaveLine({
  swell,
  onDark = false,
  className,
}: {
  swell?: string
  onDark?: boolean
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 390 34"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("pointer-events-none block h-6 w-full", className)}
    >
      {swell && <path d="M0 34V20C80 6 160 32 240 20C300 11 350 12 390 20V34Z" fill={swell} />}
      <path
        d="M0 15C80 1 160 27 240 15C300 6 350 7 390 15"
        fill="none"
        stroke={onDark ? "#8CBCEB" : "var(--wave-1)"}
        strokeWidth={3}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M0 20C80 6 160 32 240 20C300 11 350 12 390 20"
        fill="none"
        stroke={onDark ? "#E0182F" : "var(--wave-2)"}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
