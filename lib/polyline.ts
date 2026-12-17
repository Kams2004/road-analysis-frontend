/** Encoded polyline (precision 5) → [lat, lon][] */
export function decodePolyline(text: string): [number, number][] {
  const out: [number, number][] = []
  let i = 0, lat = 0, lon = 0
  const next = () => {
    let shift = 0, value = 0, b = 0
    do { b = text.charCodeAt(i++) - 63; value |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20 && i < text.length)
    return value & 1 ? ~(value >> 1) : value >> 1
  }
  while (i < text.length) { lat += next(); lon += next(); out.push([lat / 1e5, lon / 1e5]) }
  return out
}
