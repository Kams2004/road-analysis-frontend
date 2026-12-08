/**
 * The live map's followed network: the national triangle (Douala – Yaoundé – Bafoussam – Douala, the main
 * axes) and every itinerary defined in the road risk assessment (ARR, their segments lie on them). By
 * default the live map shows the detections on it; the others appear along a route searched or a section
 * chosen (start → end).
 */
import type { LatLon } from "@/lib/routes-api"

export const NETWORK_CORRIDOR_M = 150

const R = 6_371_000
const CELL_DEG = 0.02                    // ≈ 2.2 km

/** "Is this point within `corridorM` of one of the lines?" — a grid of the lines' segments, so
 * thousands of clusters can be checked against thousands of km of road at once. */
export function corridorIndex(lines: LatLon[][], corridorM = NETWORK_CORRIDOR_M): (p: LatLon) => boolean {
  const cells = new Map<string, [LatLon, LatLon][]>()
  const pad = corridorM / 111_000
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1]
      const s = Math.min(a[0], b[0]) - pad, n = Math.max(a[0], b[0]) + pad
      const k = Math.cos((a[0] * Math.PI) / 180) || 1
      const w = Math.min(a[1], b[1]) - pad / k, e = Math.max(a[1], b[1]) + pad / k
      for (let y = Math.floor(s / CELL_DEG); y <= Math.floor(n / CELL_DEG); y++) {
        for (let x = Math.floor(w / CELL_DEG); x <= Math.floor(e / CELL_DEG); x++) {
          const key = `${y}:${x}`
          const list = cells.get(key)
          if (list) list.push([a, b])
          else cells.set(key, [[a, b]])
        }
      }
    }
  }
  return (p: LatLon) => {
    const list = cells.get(`${Math.floor(p[0] / CELL_DEG)}:${Math.floor(p[1] / CELL_DEG)}`)
    if (!list) return false
    return list.some(([a, b]) => segmentDistanceM(p, a, b) <= corridorM)
  }
}

function segmentDistanceM(p: LatLon, a: LatLon, b: LatLon): number {
  const k = Math.cos((p[0] * Math.PI) / 180)
  const ax = (a[1] - p[1]) * k, ay = a[0] - p[0], bx = (b[1] - p[1]) * k, by = b[0] - p[0]
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy
  const f = l2 === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / l2))
  return Math.hypot(ax + f * dx, ay + f * dy) * (Math.PI / 180) * R
}

/** The national triangle's stops (N3 via Édéa, N4 via Bafia, N5 via Nkongsamba). */
export const TRIANGLE_LEGS: [LatLon, LatLon][] = [
  [[4.0511, 9.7679], [3.8667, 11.5167]],     // Douala → Yaoundé (N3)
  [[3.8667, 11.5167], [5.4778, 10.4176]],    // Yaoundé → Bafoussam (N4)
  [[5.4778, 10.4176], [4.0511, 9.7679]],     // Bafoussam → Douala (N5)
]
