// Contrast helpers for text on a line's colour. Only hex colours (as validated by core) are measured.
const INK = '#1B2430'
const INK_INVERSE = '#FFFFFF'
const EDGE_LUMINANCE = 0.6
// Only lines lighter than this get a casing: they would vanish on the white map without one.
const CASING_LUMINANCE = 0.5
// How much darker than the line the casing is, in OKLCH lightness.
const CASING_STEP = 0.22

function channel(value: number): number {
  const scaled = value / 255
  return scaled <= 0.03928 ? scaled / 12.92 : Math.pow((scaled + 0.055) / 1.055, 2.4)
}

/** Relative luminance of a 3- or 6-digit hex colour. */
export function luminance(hex: string): number {
  const [r, g, b] = rgbOf(hex).map(channel)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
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

/** Whether a line is light enough to need a darker casing to stand out on the map. */
export function needsCasing(lineColour: string): boolean {
  return luminance(lineColour) > CASING_LUMINANCE
}

/** The colour of the casing that frames a light line: the same hue, a shade darker. */
export function casingColour(lineColour: string): string {
  const [r, g, b] = rgbOf(lineColour).map(channel)
  const [lightness, a, bb] = linearToOklab(r, g, b)
  const chroma = Math.hypot(a, bb)
  const hue = Math.atan2(bb, a)
  const target = lightness - CASING_STEP
  // Shifting lightness can push the colour out of the sRGB gamut, so chroma is reduced until it fits.
  let c = chroma
  let rgb = oklabToLinear(target, c * Math.cos(hue), c * Math.sin(hue))
  while (c > 0 && !rgb.every((v) => v >= -0.0005 && v <= 1.0005)) {
    c = Math.max(0, c - 0.005)
    rgb = oklabToLinear(target, c * Math.cos(hue), c * Math.sin(hue))
  }
  return toHex(rgb)
}

function rgbOf(hex: string): [number, number, number] {
  let clean = hex.replace('#', '')
  if (clean.length === 3) clean = clean.split('').map((c) => c + c).join('')
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16)) as [number, number, number]
}

function encode(value: number): number {
  const v = Math.min(1, Math.max(0, value))
  const srgb = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
  return Math.round(srgb * 255)
}

function toHex([r, g, b]: number[]): string {
  return '#' + [r, g, b].map((v) => encode(v).toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** Linear sRGB to OKLab (Björn Ottosson's matrices). */
function linearToOklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** OKLab to linear sRGB. */
function oklabToLinear(L: number, a: number, b: number): number[] {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3)
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}
