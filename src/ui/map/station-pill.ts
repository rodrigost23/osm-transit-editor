import type * as maplibregl from 'maplibre-gl'

// Image size in pixels, at the pixel ratio below: 14 by 8 CSS pixels.
const WIDTH = 28
const HEIGHT = 16
const PIXEL_RATIO = 2
const BORDER = 4
// The width of one diagonal stripe, in image pixels.
const STRIPE = 4
// How far the stripes reach past the shape, so the rotated bands cover all of it.
const REACH = WIDTH + HEIGHT

/** The name of the image for a station served by the given lines, one colour each, in line order. */
export function pillImageName(colours: readonly string[]): string {
  return `station-pill-${colours.join('-')}`
}

function pillPath(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  const radius = height / 2
  context.beginPath()
  context.moveTo(x + radius, y)
  context.lineTo(x + width - radius, y)
  context.arc(x + width - radius, y + radius, radius, -Math.PI / 2, Math.PI / 2)
  context.lineTo(x + radius, y + height)
  context.arc(x + radius, y + radius, radius, Math.PI / 2, (3 * Math.PI) / 2)
  context.closePath()
}

/**
 * Adds the image of a station shape to the map, once. The outline is made of diagonal stripes, one colour
 * per line, repeating in line order. Inside, a white pill frames the stripes as a border. The long side is
 * horizontal, so the icon turns to lie across the track.
 */
export function ensurePillImage(map: maplibregl.Map, colours: readonly string[]): string {
  const name = pillImageName(colours)
  if (map.hasImage(name) || colours.length === 0) return name
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (!context) return name
  context.save()
  pillPath(context, 0, 0, WIDTH, HEIGHT)
  context.clip()
  // Stripes run diagonally: a rotated frame, centred on the shape, with one band per colour, repeated.
  context.translate(WIDTH / 2, HEIGHT / 2)
  context.rotate(-Math.PI / 4)
  const cycle = STRIPE * colours.length
  for (let start = -REACH; start < REACH; start += cycle) {
    colours.forEach((colour, index) => {
      context.fillStyle = colour
      context.fillRect(start + index * STRIPE, -REACH, STRIPE, 2 * REACH)
    })
  }
  context.restore()
  // The white inside, so the stripes read as a border.
  pillPath(context, BORDER, BORDER, WIDTH - 2 * BORDER, HEIGHT - 2 * BORDER)
  context.fillStyle = '#ffffff'
  context.fill()
  map.addImage(name, context.getImageData(0, 0, WIDTH, HEIGHT), { pixelRatio: PIXEL_RATIO })
  return name
}
