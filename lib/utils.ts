import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Text colour readable on a solid hex background: near-black on light colours (yellow, orange,
 * light grey…), white on dark ones. */
export function textOn(hex: string): string {
  const h = hex.replace("#", "")
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6)
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  // contrast with white vs with near-black (#111827, L ≈ 0.012): pick the larger
  return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.062) ? "#ffffff" : "#111827"
}
