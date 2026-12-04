// What a click on the map does. The map queries the features under the pointer once; this picks one by priority.
import type { RefKey } from '@/core/osm/model'

/** The layer ids of each kind of clickable thing, in the order the map defines them. */
export interface ClickLayers {
  entrance: readonly string[]
  platform: readonly string[]
  /** Stop dots and stop names, drawn from the close zoom. Their features are single stops. */
  stop: readonly string[]
  /** Station points drawn when zoomed out: one per station. */
  station: readonly string[]
  /** The station capsules, drawn when zoomed out. */
  pill: readonly string[]
  line: readonly string[]
}

/** A feature under the pointer: the layer it is drawn in and its properties. */
export interface ClickHit {
  layer: string
  properties: Record<string, unknown>
  /** Where the feature is, as [lon, lat]. Used to zoom in on a station that is not an object. */
  at: [number, number]
}

export type ClickAction =
  /** An OSM object is selected: a stop position, platform or entrance, or a stop_area (key r<id>). */
  | { type: 'object'; key: RefKey }
  /** A line is clicked: the caller selects it, or clears it when it is the selected one. */
  | { type: 'line'; id: number }
  /** A station point that is only a distance cluster: nothing is selected, the map zooms in to it. */
  | { type: 'zoom'; at: [number, number] }
  /** Empty map: everything is cleared. */
  | { type: 'clear' }

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined)

/** The stop_area a zoomed-out station stands for, as the key r<id>, when it has one. */
function areaKey(hit: ClickHit): RefKey | undefined {
  const area = text(hit.properties.area)
  return area !== undefined && /^\d+$/.test(area) ? `r${area}` : undefined
}

/**
 * Picks the action for a click. Priority: entrance, platform, stop, station point or capsule, line, empty map.
 * A click on an object never also toggles the line below it.
 */
export function pickClick(hits: readonly ClickHit[], layers: ClickLayers): ClickAction {
  const firstIn = (ids: readonly string[]) => hits.find((hit) => ids.includes(hit.layer))
  for (const ids of [layers.entrance, layers.platform, layers.stop]) {
    const hit = firstIn(ids)
    const ref = hit && text(hit.properties.ref)
    if (ref) return { type: 'object', key: ref }
  }
  const station = firstIn([...layers.station, ...layers.pill])
  if (station) {
    const key = areaKey(station)
    if (key) return { type: 'object', key }
    return { type: 'zoom', at: station.at }
  }
  const line = firstIn(layers.line)
  const id = line ? Number(line.properties.relationId) : NaN
  if (Number.isFinite(id)) return { type: 'line', id }
  return { type: 'clear' }
}
