import { resolveColour } from './colour'
import type { RouteSource } from './geojson'

type Point = [number, number]

/** Line ends closer than this, in degrees, are joined: the end of one way meets the start of the next. About 30 m. */
const JOIN_DISTANCE = 0.0003

export interface ArrowFeature {
  type: 'Feature'
  geometry: { type: 'LineString'; coordinates: Point[] }
  properties: { colour: string }
}

export interface ArrowCollection {
  type: 'FeatureCollection'
  features: ArrowFeature[]
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

/**
 * The track of a route as continuous paths, each running in the direction of travel of the route. OSM ways keep
 * their own direction, which the route does not follow, so each way is turned to continue the one before it.
 * A gap between two ways starts a new path, and its direction is kept as stored.
 */
export function routePaths(route: RouteSource): Point[][] {
  const lines = route.lines.map((line) => [...line])
  if (lines.length > 1) {
    // The first way has no way before it, so its direction follows from the second one: it must end where the second starts.
    const [first, second] = lines
    const startsNear = Math.min(distance(first[0], second[0]), distance(first[0], second[second.length - 1]))
    const endsNear = Math.min(distance(first[first.length - 1], second[0]), distance(first[first.length - 1], second[second.length - 1]))
    if (startsNear < endsNear) first.reverse()
  }
  const paths: Point[][] = []
  let current: Point[] | null = null
  for (const line of lines) {
    let points = line
    if (current) {
      const end = current[current.length - 1]
      if (distance(points[points.length - 1], end) < distance(points[0], end)) points = [...points].reverse()
      if (distance(points[0], end) <= JOIN_DISTANCE) {
        current.push(...points.slice(1))
        continue
      }
      paths.push(current)
    }
    current = points
  }
  if (current) paths.push(current)
  return paths
}

/**
 * The routes to draw arrows on: the selected route, then the other routes of its line on a track no route before
 * them uses. Routes on the same ways share one track, so one set of arrows serves them. Nothing when no route is selected.
 */
export function arrowRoutes(group: readonly RouteSource[], selectedId: number | null, onlySelected = false): RouteSource[] {
  const selected = group.find((route) => route.id === selectedId)
  if (!selected) return []
  if (onlySelected) return [selected]
  const tracks = new Set<string>()
  const chosen: RouteSource[] = []
  for (const route of [selected, ...group.filter((other) => other !== selected)]) {
    const track = route.ways ? [...route.ways].sort((a, b) => a - b).join(',') : String(route.id)
    if (tracks.has(track)) continue
    tracks.add(track)
    chosen.push(route)
  }
  return chosen
}

/**
 * Without a selection, arrows show only where the routes of a line run on their own ways: the parts of each
 * route that no other route of the line uses. Shared stretches get none. Needs the ways of the routes.
 */
export function unselectedArrowRoutes(group: readonly RouteSource[]): RouteSource[] {
  if (group.length < 2) return []
  return group.flatMap((route) => {
    if (!route.ways) return []
    const others = new Set(group.filter((other) => other !== route).flatMap((other) => other.ways ?? []))
    const keep = route.ways.map((way) => !others.has(way))
    const lines = route.lines.filter((_, at) => keep[at])
    const ways = route.ways.filter((_, at) => keep[at])
    return lines.length > 0 ? [{ ...route, lines, ways }] : []
  })
}

/** One line per continuous path of each route, in the route's direction, with the colour of the route. */
export function arrowsToGeoJSON(routes: readonly RouteSource[]): ArrowCollection {
  return {
    type: 'FeatureCollection',
    features: routes.flatMap((route) => {
      const { colour } = resolveColour(route.tags.colour)
      return routePaths(route)
        .filter((path) => path.length > 1)
        .map((path) => ({ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: path }, properties: { colour } }))
    }),
  }
}
