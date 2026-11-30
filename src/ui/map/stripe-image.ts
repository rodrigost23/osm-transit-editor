import type * as maplibregl from 'maplibre-gl'
import { dotImageName } from '@/core/data/geojson'

/** The width of a shared way, in CSS pixels. MapLibre stretches a line pattern's image height over the line width. */
export const SHARED_LINE_WIDTH = 4
/** The length of one colour band along a line, in CSS pixels. */
export const BAND_LENGTH = 16
const PIXEL_RATIO = 2

/** The name of the image of diagonal stripes in the given colours, in order. */
export function stripeImageName(colours: readonly string[]): string {
  return `stripe-${colours.join('-')}`
}

/**
 * The index of the colour at a point of a stripe tile, in image pixels. The tile is one band length per colour
 * wide and the line's full height. Each row shifts the bands by a share of one band length, so a band crosses
 * the line at a shallow angle: across the whole width the boundary moves one band length along the line.
 */
export function stripeColourIndex(x: number, y: number, height: number, band: number, count: number): number {
  const shift = ((y + 0.5) / height) * band
  const cell = Math.floor((x + shift) / band)
  return ((cell % count) + count) % count
}

/** Paints the stripe tile: one band per colour, in order, repeated along the line. */
function paintStripes(context: CanvasRenderingContext2D, colours: readonly string[], height: number): void {
  const band = BAND_LENGTH * PIXEL_RATIO
  const width = band * colours.length
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      context.fillStyle = colours[stripeColourIndex(x, y, height, band, colours.length)]
      context.fillRect(x, y, 1, 1)
    }
  }
}

/** Paints diagonal bands of the colours, one band per colour, repeated, across a square of the given size. */
function paintDiagonal(context: CanvasRenderingContext2D, colours: readonly string[], stripe: number, size: number): void {
  const cycle = stripe * colours.length
  // Each band is the strip between two lines of constant x + y, cut across the whole square.
  const reach = size * 4
  for (let start = -2 * size; start < 2 * size; start += cycle) {
    colours.forEach((colour, index) => {
      const a = start + index * stripe
      const b = a + stripe
      context.fillStyle = colour
      context.beginPath()
      context.moveTo(a + reach, -reach)
      context.lineTo(b + reach, -reach)
      context.lineTo(b - reach, reach)
      context.lineTo(a - reach, reach)
      context.closePath()
      context.fill()
    })
  }
}

// A station dot: 20 image pixels, 10 CSS pixels across, with a white centre so the stripes read as a ring.
const DOT_SIZE = 20
const DOT_INNER = 6

/** Adds a dot striped in the colours of the lines serving a station, to the map, once. */
export function ensureDotImage(map: maplibregl.Map, colours: readonly string[]): string {
  const name = dotImageName(colours)
  if (map.hasImage(name) || colours.length === 0) return name
  const canvas = document.createElement('canvas')
  canvas.width = DOT_SIZE
  canvas.height = DOT_SIZE
  const context = canvas.getContext('2d')
  if (!context) return name
  const centre = DOT_SIZE / 2
  context.save()
  context.beginPath()
  context.arc(centre, centre, centre, 0, 2 * Math.PI)
  context.clip()
  paintDiagonal(context, colours, DOT_SIZE / colours.length, DOT_SIZE)
  context.restore()
  context.beginPath()
  context.arc(centre, centre, DOT_INNER, 0, 2 * Math.PI)
  context.fillStyle = '#ffffff'
  context.fill()
  map.addImage(name, context.getImageData(0, 0, DOT_SIZE, DOT_SIZE), { pixelRatio: PIXEL_RATIO })
  return name
}

/**
 * Adds a tile of diagonal stripes, one colour per line, to the map, once. The tile repeats along a line, so a
 * track shared by several lines is drawn as one line with diagonal stripes. Its height is the line width, so the
 * tile is drawn at its own size and each band is exactly BAND_LENGTH long along the line.
 */
export function ensureStripeImage(map: maplibregl.Map, colours: readonly string[]): string {
  const name = stripeImageName(colours)
  if (map.hasImage(name) || colours.length < 2) return name
  const height = SHARED_LINE_WIDTH * PIXEL_RATIO
  const canvas = document.createElement('canvas')
  canvas.width = BAND_LENGTH * PIXEL_RATIO * colours.length
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return name
  paintStripes(context, colours, height)
  map.addImage(name, context.getImageData(0, 0, canvas.width, height), { pixelRatio: PIXEL_RATIO })
  return name
}
