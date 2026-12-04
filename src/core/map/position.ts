// Map position and selection in the URL hash: #map=zoom/lat/lon&line=r123&station=n456&obj=n789.
// The position is in the form iD uses. line is a route relation id; station is a stop key ("n" + node id);
// obj is the selected OSM object (a RefKey: "n", "w" or "r" + id).
import type { RefKey } from '@/core/osm/model'

export interface MapPosition {
  lat: number
  lon: number
  zoom: number
}

/** The selected line (a route relation id), station (a stop key) and object (a RefKey), or null for none. */
export interface Selection {
  line: number | null
  station: string | null
  object?: RefKey | null
}

const pattern = /^#?map=(\d{1,2}(?:\.\d+)?)\/(-?\d{1,2}(?:\.\d+)?)\/(-?\d{1,3}(?:\.\d+)?)$/
const NO_SELECTION: Selection = { line: null, station: null, object: null }

/** Reads a position from a hash; returns null if it is missing or out of range. */
export function parseHash(hash: string): MapPosition | null {
  const [mapPart] = hash.replace(/^#/, '').split('&')
  const match = pattern.exec(`#${mapPart}`)
  if (!match) return null
  const zoom = Number(match[1])
  const lat = Number(match[2])
  const lon = Number(match[3])
  if (zoom > 24 || Math.abs(lat) > 85 || Math.abs(lon) > 180) return null
  return { lat, lon, zoom }
}

/** Reads the selection from a hash. Ids that are not well formed are ignored. */
export function parseSelection(hash: string): Selection {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const line = /^r(\d{1,15})$/.exec(params.get('line') ?? '')
  const station = /^[nw]\d{1,15}$/.exec(params.get('station') ?? '')
  const object = /^[nwr]\d{1,15}$/.exec(params.get('obj') ?? '')
  return {
    line: line ? Number(line[1]) : null,
    station: station ? station[0] : null,
    object: object ? object[0] : null,
  }
}

/** Writes a hash with the position and, when given, the selection. Missing parts are left out. */
export function formatHash(position: MapPosition, selection: Selection = NO_SELECTION): string {
  const { lat, lon, zoom } = position
  const parts = [`map=${zoom.toFixed(2)}/${lat.toFixed(5)}/${lon.toFixed(5)}`]
  if (selection.line !== null) parts.push(`line=r${selection.line}`)
  if (selection.station) parts.push(`station=${selection.station}`)
  if (selection.object) parts.push(`obj=${selection.object}`)
  return `#${parts.join('&')}`
}
