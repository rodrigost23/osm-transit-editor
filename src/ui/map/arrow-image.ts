import type * as maplibregl from 'maplibre-gl'
import { contrastText } from '@/core/data/geojson'

const PIXEL_RATIO = 2
// A chevron pointing right, drawn in the contrast colour of the line it sits on. Shown at half size on the map.
const SIZE = 20

/** Adds the arrow for a line of the given colour to the map, once. The arrow follows the line it is placed on. */
export function ensureArrowImage(map: maplibregl.Map, colour: string): string {
  const name = `arrow-${colour}`
  if (map.hasImage(name)) return name
  const canvas = document.createElement('canvas')
  canvas.width = SIZE * PIXEL_RATIO
  canvas.height = SIZE * PIXEL_RATIO
  const context = canvas.getContext('2d')
  if (!context) return name
  const size = canvas.width
  context.strokeStyle = contrastText(colour)
  context.lineWidth = size * 0.08
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(size * 0.36, size * 0.3)
  context.lineTo(size * 0.64, size * 0.5)
  context.lineTo(size * 0.36, size * 0.7)
  context.stroke()
  map.addImage(name, context.getImageData(0, 0, size, size), { pixelRatio: PIXEL_RATIO })
  return name
}
