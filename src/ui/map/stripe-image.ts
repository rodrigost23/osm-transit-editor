import type * as maplibregl from 'maplibre-gl'
import { dotImageName } from '@/core/data/geojson'

// The width of one stripe, in image pixels, at the pixel ratio below: 6 CSS pixels, so each colour is a visible band.
const STRIPE = 36
const PIXEL_RATIO = 2

/** The name of the image of diagonal stripes in the given colours, in order. */
export function stripeImageName(colours: readonly string[]): string {
  return `stripe-${colours.join('-')}`
}

/** Paints diagonal bands of the colours, one band per colour, repeated, across a square of the given size. */
function paintStripes(context: CanvasRenderingContext2D, colours: readonly string[], stripe: number, size: number): void {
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
  paintStripes(context, colours, DOT_SIZE / colours.length, DOT_SIZE)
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
 * track shared by several lines is drawn as one line with diagonal stripes. The stripes run along x + y, so
 * the tile repeats seamlessly in both directions.
 */
export function ensureStripeImage(map: maplibregl.Map, colours: readonly string[]): string {
  const name = stripeImageName(colours)
  if (map.hasImage(name) || colours.length < 2) return name
  const cycle = STRIPE * colours.length
  // A tile of two cycles, so the stripes line up when the tile repeats.
  const size = cycle * 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return name
  paintStripes(context, colours, STRIPE, size)
  map.addImage(name, context.getImageData(0, 0, size, size), { pixelRatio: PIXEL_RATIO })
  return name
}
