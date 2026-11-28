// Contrast helpers for text on a line's colour. Only hex colours (as validated by core) are measured.
const INK = '#1B2430'
const INK_INVERSE = '#FFFFFF'
const EDGE_LUMINANCE = 0.6

function channel(value: number): number {
  const scaled = value / 255
  return scaled <= 0.03928 ? scaled / 12.92 : Math.pow((scaled + 0.055) / 1.055, 2.4)
}

/** Relative luminance of a 3- or 6-digit hex colour. */
export function luminance(hex: string): number {
  let clean = hex.replace('#', '')
  if (clean.length === 3) clean = clean.split('').map((c) => c + c).join('')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16))
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG contrast ratio between two hex colours. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** The text colour with the higher contrast on the line colour: ink or white. */
export function badgeInk(lineColour: string): string {
  return contrast(lineColour, INK) >= contrast(lineColour, INK_INVERSE) ? INK : INK_INVERSE
}

/** Pale colours need a hairline edge so they stay visible on the white map. */
export function needsEdge(lineColour: string): boolean {
  return luminance(lineColour) > EDGE_LUMINANCE
}

/** The colour of the casing that frames a line: ink on light lines, white on dark ones. */
export function casingColour(lineColour: string): string {
  return badgeInk(lineColour)
}
