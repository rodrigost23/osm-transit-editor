import type * as maplibregl from 'maplibre-gl'
import { pillImageName } from '@/core/data/geojson'

// Image size in pixels, at the pixel ratio below: the height is 8 CSS pixels, the width grows per line.
const HEIGHT = 16
const PIXEL_RATIO = 2
// Each line gets a dot of this radius, spaced along the long side of the shape.
const DOT_RADIUS = 4
const DOT_SPACING = 10
const END_PADDING = 6
// The width of the outline, in image pixels: one CSS pixel.
const BORDER = 2

/** The width of the shape for a number of lines, in image pixels. */
export function pillWidth(lines: number): number {
  return 2 * END_PADDING + (lines - 1) * DOT_SPACING + 2 * DOT_RADIUS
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
 * Adds the image of a station shared by several lines to the map, once: a white capsule with one coloured dot
 * per line, in line order. The long side is horizontal, so the icon turns to lie across the track.
 */
export function ensurePillImage(map: maplibregl.Map, colours: readonly string[]): string {
  const name = pillImageName(colours)
  if (map.hasImage(name) || colours.length === 0) return name
  const width = pillWidth(colours.length)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (!context) return name
  // The outline sits inside the image, so it is not cut at the edges.
  pillPath(context, BORDER / 2, BORDER / 2, width - BORDER, HEIGHT - BORDER)
  context.fillStyle = '#ffffff'
  context.fill()
  context.lineWidth = BORDER
  context.strokeStyle = '#c9ced6'
  context.stroke()
  colours.forEach((colour, index) => {
    context.beginPath()
    context.arc(END_PADDING + DOT_RADIUS + index * DOT_SPACING, HEIGHT / 2, DOT_RADIUS, 0, 2 * Math.PI)
    context.fillStyle = colour
    context.fill()
  })
  map.addImage(name, context.getImageData(0, 0, width, HEIGHT), { pixelRatio: PIXEL_RATIO })
  return name
}

/**
 * Makes sure the image of every capsule is on the map, and removes the capsule images no capsule uses any
 * more, so the images do not pile up as stations change.
 */
export function ensurePillImages(map: maplibregl.Map, stations: readonly { properties: { colours: string[] } }[]): void {
  const used = new Set(stations.map(({ properties }) => ensurePillImage(map, properties.colours)))
  for (const name of map.listImages?.() ?? []) {
    if (name.startsWith('station-pill-') && !used.has(name)) map.removeImage(name)
  }
}
