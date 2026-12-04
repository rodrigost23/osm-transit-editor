import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type * as maplibregl from 'maplibre-gl'
import { DoorOpen, LogIn, LogOut, type LucideIcon } from 'lucide-react'

/** The image of each way an entrance can be used: the icon on a white disc with a dark outline. */
const ICONS: Record<string, LucideIcon> = {
  'entrance-both': DoorOpen,
  'entrance-entry': LogIn,
  'entrance-exit': LogOut,
}

const SIZE = 28
const PIXEL_RATIO = 2

function load(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = source
  })
}

/** Adds the entrance icons to the map, once. Resolves when they can be used by a layer. */
export async function ensureEntranceIcons(map: maplibregl.Map): Promise<void> {
  for (const [name, Icon] of Object.entries(ICONS)) {
    if (map.hasImage(name)) continue
    const svg = renderToStaticMarkup(createElement(Icon, { size: 16, color: '#1b2430', strokeWidth: 2.2 }))
    const image = await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
    const canvas = document.createElement('canvas')
    canvas.width = SIZE * PIXEL_RATIO
    canvas.height = SIZE * PIXEL_RATIO
    const context = canvas.getContext('2d')
    if (!context || map.hasImage(name)) continue
    context.scale(PIXEL_RATIO, PIXEL_RATIO)
    context.beginPath()
    context.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, 2 * Math.PI)
    context.fillStyle = '#ffffff'
    context.fill()
    context.lineWidth = 2
    context.strokeStyle = '#1b2430'
    context.stroke()
    context.drawImage(image, (SIZE - 16) / 2, (SIZE - 16) / 2, 16, 16)
    map.addImage(name, context.getImageData(0, 0, SIZE * PIXEL_RATIO, SIZE * PIXEL_RATIO), { pixelRatio: PIXEL_RATIO })
  }
}
