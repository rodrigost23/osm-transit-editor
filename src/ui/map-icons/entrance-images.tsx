import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type * as maplibregl from 'maplibre-gl'
import { LogIn, LogOut, type LucideIcon } from 'lucide-react'
import { iconForMode } from '@/ui/components/mode-icons'
import { logoUrl } from '@/core/data/logos'

const INK = '#1b2430'
const ACCENT = '#2457d6'
const PIXEL_RATIO = 2
const MODES = ['subway', 'train', 'monorail', 'light_rail', 'tram', 'bus', 'ferry', 'other']
const USES = ['entry', 'exit', 'both'] as const

function load(source: string, crossOrigin = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    if (crossOrigin) image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = source
  })
}

async function glyph(Icon: LucideIcon, size: number, colour: string, strokeWidth: number): Promise<HTMLImageElement> {
  const svg = renderToStaticMarkup(createElement(Icon, { size, color: colour, strokeWidth }))
  return load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, size: number, radius: number) {
  context.beginPath()
  context.roundRect(x, y, size, size, radius)
}

/** Room around a tile for its shadow and for the badge that sticks out at the corner. */
const PAD = 3
const BADGE_OUT = 6

/** A white rounded tile with a soft shadow and no outline, holding one glyph. Same look as `MapIcon`. */
function drawTile(context: CanvasRenderingContext2D, size: number, image: HTMLImageElement, glyphSize: number) {
  context.save()
  context.shadowColor = 'rgba(27, 36, 48, 0.32)'
  context.shadowBlur = 3
  context.shadowOffsetY = 1
  roundedRect(context, PAD, PAD, size, size / 4)
  context.fillStyle = '#ffffff'
  context.fill()
  context.restore()
  context.drawImage(image, PAD + (size - glyphSize) / 2, PAD + (size - glyphSize) / 2, glyphSize, glyphSize)
}

function canvasOf(size: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas')
  canvas.width = size * PIXEL_RATIO
  canvas.height = size * PIXEL_RATIO
  const context = canvas.getContext('2d')
  if (!context) return null
  context.scale(PIXEL_RATIO, PIXEL_RATIO)
  return { canvas, context }
}

function add(map: maplibregl.Map, name: string, size: number, context: CanvasRenderingContext2D) {
  if (map.hasImage(name)) return
  map.addImage(name, context.getImageData(0, 0, size * PIXEL_RATIO, size * PIXEL_RATIO), { pixelRatio: PIXEL_RATIO })
}

/** The image name of the large marker with the operator's symbol. */
export function logoIconName(use: string, file: string): string {
  return `entrance-${use}-symbol:${file}`
}

/** The round direction badge in the corner of a large tile. */
function drawBadge(context: CanvasRenderingContext2D, tile: number, badge: number, image: HTMLImageElement) {
  const centre = PAD + tile - 2
  context.save()
  context.shadowColor = 'rgba(27, 36, 48, 0.32)'
  context.shadowBlur = 2
  context.beginPath()
  context.arc(centre, centre, badge / 2, 0, 2 * Math.PI)
  context.fillStyle = ACCENT
  context.fill()
  context.restore()
  context.lineWidth = 1.5
  context.strokeStyle = '#ffffff'
  context.stroke()
  context.drawImage(image, centre - 5, centre - 5, 10, 10)
}

/**
 * Adds the entrance markers to the map, once. Each way of using an entrance has a small tile with only the log-in
 * or log-out glyph (log-in also for an entrance used both ways), and one tile per transport mode with the mode's icon
 * and a badge with that glyph in the corner, used from the highest zoom. When the network has a symbol
 * on Wikidata, the large tile shows it in place of the mode icon.
 */
export async function ensureEntranceIcons(map: maplibregl.Map, logoFile?: string | null): Promise<void> {
  // The operator's symbol, when the network has one and the image can be read.
  const symbol = logoFile ? await load(logoUrl(logoFile, 96), true).catch(() => null) : null
  const small = 22
  const large = 32
  const badge = 16
  for (const use of USES) {
    const Use = use === 'exit' ? LogOut : LogIn
    const name = `entrance-${use}`
    if (!map.hasImage(name)) {
      const target = canvasOf(small + PAD * 2)
      if (!target) continue
      drawTile(target.context, small, await glyph(Use, 14, INK, 2.4), 14)
      add(map, name, small + PAD * 2, target.context)
    }
    const badgeImage = await glyph(Use, 10, '#ffffff', 3)
    if (symbol && logoFile && !map.hasImage(logoIconName(use, logoFile))) {
      const full = large + PAD * 2 + BADGE_OUT
      const target = canvasOf(full)
      if (target) {
        try {
          drawTile(target.context, large, symbol, 22)
          drawBadge(target.context, large, badge, badgeImage)
          add(map, logoIconName(use, logoFile), full, target.context)
        } catch {
          // A symbol the canvas cannot read leaves the mode icon in place.
        }
      }
    }
    for (const mode of MODES) {
      const largeName = `entrance-${use}-${mode}`
      if (map.hasImage(largeName)) continue
      // The badge sticks out past the tile, so the image has room for it on the right and at the bottom.
      const full = large + PAD * 2 + BADGE_OUT
      const target = canvasOf(full)
      if (!target) continue
      const { context } = target
      context.save()
      drawTile(context, large, await glyph(iconForMode(mode), 20, INK, 2.2), 20)
      context.restore()
      drawBadge(context, large, badge, badgeImage)
      add(map, largeName, full, context)
    }
  }
}
