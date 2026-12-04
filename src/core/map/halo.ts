// The shape drawn around the selected object: a ring for a point, an outline for a platform way, and a ring
// around each stop of a stop_area.
import type { RouteSource } from '@/core/data/route'
import { parseRefKey, type RefKey } from '@/core/osm/model'

type LonLat = [number, number]

export interface HaloFeature {
  type: 'Feature'
  geometry: { type: 'Point'; coordinates: LonLat } | { type: 'LineString'; coordinates: LonLat[] }
  properties: Record<string, never>
}

export interface HaloCollection {
  type: 'FeatureCollection'
  features: HaloFeature[]
}

export const EMPTY_HALO: HaloCollection = { type: 'FeatureCollection', features: [] }

const point = (coordinates: LonLat): HaloFeature => ({ type: 'Feature', geometry: { type: 'Point', coordinates }, properties: {} })
const outline = (coordinates: LonLat[]): HaloFeature => ({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: {} })

/** Where an object is, from the loaded routes: its outline when it is a way with one, otherwise its point. */
function shapeOf(routes: readonly RouteSource[], key: RefKey): HaloFeature | null {
  for (const route of routes) {
    const stop = route.stops?.find((candidate) => candidate.key === key)
    if (stop) return point([stop.lon, stop.lat])
    const platform = route.platforms?.find((candidate) => candidate.key === key)
    if (platform) return platform.outline && platform.outline.length > 1 ? outline(platform.outline) : point([platform.lon, platform.lat])
    for (const area of route.stopAreas ?? []) {
      const member = area.members.find((candidate) => candidate.key === key)
      if (!member) continue
      if (member.outline && member.outline.length > 1) return outline(member.outline)
      if (member.lat !== undefined && member.lon !== undefined) return point([member.lon, member.lat])
    }
  }
  return null
}

/** The halo of several objects: the selected one and the one a list row is hovered on. */
export function haloOfAll(routes: readonly RouteSource[], keys: readonly (RefKey | null)[]): HaloCollection {
  const features = keys.flatMap((key) => haloOf(routes, key).features)
  return features.length === 0 ? EMPTY_HALO : { type: 'FeatureCollection', features }
}

/** The halo of the selected object, or an empty collection when nothing is selected or its place is not loaded. */
export function haloOf(routes: readonly RouteSource[], key: RefKey | null): HaloCollection {
  const ref = key ? parseRefKey(key) : undefined
  if (!key || !ref) return EMPTY_HALO
  if (ref.type === 'relation') {
    const area = routes.flatMap((route) => route.stopAreas ?? []).find((candidate) => candidate.id === ref.id)
    if (!area) return EMPTY_HALO
    // A ring around each stop of the area: the members that are stop positions, or stops of a loaded route.
    const stopKeys = new Set(routes.flatMap((route) => route.stops ?? []).map((stop) => stop.key))
    const features = area.members
      .filter((member) => member.kind === 'Stop position' || stopKeys.has(member.key))
      .flatMap((member) => {
        const shape = shapeOf(routes, member.key)
        return shape?.geometry.type === 'Point' ? [shape] : []
      })
    return { type: 'FeatureCollection', features }
  }
  const shape = shapeOf(routes, key)
  return shape ? { type: 'FeatureCollection', features: [shape] } : EMPTY_HALO
}
