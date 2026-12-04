import type { RouteSource } from '@/core/data/route'
import { parseRefKey } from '@/core/osm/model'

/** The tags of a node or way the app already holds for a route, or null when the object was not loaded. */
export function tagsOfKey(route: RouteSource, key: string): Record<string, string> | null {
  const ref = parseRefKey(key)
  if (!ref || ref.type === 'relation') return null
  for (const data of [route.raw?.data, route.raw?.stopAreas]) {
    const element = data?.[ref.type === 'node' ? 'nodes' : 'ways'].get(ref.id)
    if (element) return element.tags
  }
  return null
}

/** The tags of a stop_area relation among the loaded ones, or null when it was not loaded. */
export function tagsOfStopArea(route: RouteSource, id: number): Record<string, string> | null {
  return route.raw?.stopAreas?.relations.get(id)?.tags ?? null
}

