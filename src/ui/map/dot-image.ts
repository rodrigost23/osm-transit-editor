import type * as maplibregl from 'maplibre-gl'
import { dotImageName } from '@/core/data/geojson'

const PIXEL_RATIO = 2
// A station dot: 20 image pixels, 10 CSS pixels across, with a white centre.
const DOT_SIZE = 20
const DOT_INNER = 6

/** Adds a dot in the colour of the top line serving a station to the map, once. */
export function ensureDotImage(map: maplibregl.Map, colours: readonly string[]): string {
  const name = dotImageName(colours)
  if (map.hasImage(name) || colours.length === 0) return name
  const canvas = document.createElement('canvas')
  canvas.width = DOT_SIZE
  canvas.height = DOT_SIZE
  const context = canvas.getContext('2d')
  if (!context) return name
  const centre = DOT_SIZE / 2
  context.beginPath()
  context.arc(centre, centre, centre, 0, 2 * Math.PI)
  context.fillStyle = colours[0]
  context.fill()
  context.beginPath()
  context.arc(centre, centre, DOT_INNER, 0, 2 * Math.PI)
  context.fillStyle = '#ffffff'
  context.fill()
  map.addImage(name, context.getImageData(0, 0, DOT_SIZE, DOT_SIZE), { pixelRatio: PIXEL_RATIO })
  return name
}
