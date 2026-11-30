// Validates an OSM colour tag and turns it into a hex colour. Any CSS colour the browser
// understands (hex, named colours, rgb(), hsl()...) is accepted and converted to hex; anything
// else falls back to a neutral grey and is flagged.
export const neutralColour = '#8a8a8a'

const hex = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const SENTINEL = '#000001'
const cache = new Map<string, { colour: string; valid: boolean }>()
let probe: CanvasRenderingContext2D | null | undefined

/** Lets the browser parse a CSS colour and returns it as hex, or null when it is not a colour. */
function browserHex(value: string): string | null {
  // Tests run in node, which has no DOM: there only hex colours are recognised.
  if (typeof document === 'undefined') return null
  try {
    probe ??= document.createElement('canvas').getContext('2d')
    if (!probe) return null
    // An invalid value leaves fillStyle at the sentinel, so it is detected by read-back.
    probe.fillStyle = SENTINEL
    probe.fillStyle = value
    const resolved = String(probe.fillStyle)
    if (resolved === SENTINEL) return null
    if (hex.test(resolved)) return resolved
    const parts = resolved.match(/^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/)
    if (!parts || Number(parts[4] ?? 1) === 0) return null
    return '#' + parts.slice(1, 4).map((c) => Math.round(Number(c)).toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}

export function resolveColour(value: string | undefined): { colour: string; valid: boolean } {
  if (value === undefined) return { colour: neutralColour, valid: false }
  const trimmed = value.trim()
  if (hex.test(trimmed)) return { colour: trimmed, valid: true }
  const cached = cache.get(trimmed)
  if (cached) return cached
  const resolved = browserHex(trimmed)
  const result = resolved ? { colour: resolved, valid: true } : { colour: neutralColour, valid: false }
  cache.set(trimmed, result)
  return result
}
