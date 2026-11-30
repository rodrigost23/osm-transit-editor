import type * as maplibregl from 'maplibre-gl'

// The width of one stripe, in image pixels, at the pixel ratio below.
const STRIPE = 6
const PIXEL_RATIO = 2

/** The name of the image of diagonal stripes in the given colours, in order. */
export function stripeImageName(colours: readonly string[]): string {
  return `stripe-${colours.join('-')}`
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
  // Each band is the strip between two lines of constant x + y, cut across the whole tile.
  const reach = size * 4
  for (let start = -2 * size; start < 2 * size; start += cycle) {
    colours.forEach((colour, index) => {
      const a = start + index * STRIPE
      const b = a + STRIPE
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
  map.addImage(name, context.getImageData(0, 0, size, size), { pixelRatio: PIXEL_RATIO })
  return name
}
