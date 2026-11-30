import { resolveColour } from './colour'
import type { RouteSource } from './geojson'

/** A line's display name: its name tag, then its ref. */
export function lineName(route: RouteSource): string {
  return route.tags.name || route.tags.ref || `Relation ${route.id}`
}

/** The colour to draw a line in, grey when the tag is missing or not a hex colour. */
export function lineColour(route: RouteSource): string {
  return resolveColour(route.tags.colour).colour
}

/** Tags a route master can give its line. Each one wins over the route's own tag when the master has it. */
const MASTER_TAGS = ['name', 'ref', 'colour', 'network', 'operator'] as const

/**
 * The route as its line is shown: when the route has a route_master, the master's name, ref,
 * colour, network and operator take the place of the route's own, and the route's other tags stay.
 */
export function lineHeader(route: RouteSource): RouteSource {
  const master = route.master
  if (!master) return route
  const tags = { ...route.tags }
  for (const key of MASTER_TAGS) {
    if (master.tags[key]) tags[key] = master.tags[key]
  }
  return { ...route, tags }
}

/**
 * The routes that belong to the same line as the given one. Routes with a route_master form
 * one line with their master. Orphan routes form one line per ref, network and operator.
 * A line usually has one route per direction, so this gives both.
 */
export function lineVariants(routes: readonly RouteSource[], id: number): RouteSource[] {
  const line = routes.find((route) => route.id === id)
  if (!line) return []
  const key = lineKey(line)
  return routes.filter((route) => lineKey(route) === key).sort((a, b) => a.id - b.id)
}

/** The key of the line a route belongs to: its route_master, or for an orphan route its ref, network and operator. */
export function lineKey(route: RouteSource): string {
  if (route.master) return `master:${route.master.id}`
  return [route.tags.ref, route.tags.network, route.tags.operator].map((value) => value ?? '').join('|')
}

/** The routes of each line, in id order: one line per route_master, or per ref, network and operator for orphans. */
export function groupLines(routes: readonly RouteSource[]): RouteSource[][] {
  const groups = new Map<string, RouteSource[]>()
  for (const route of [...routes].sort((a, b) => a.id - b.id)) {
    const key = lineKey(route)
    groups.set(key, [...(groups.get(key) ?? []), route])
  }
  return [...groups.values()]
}

/** The routes with at least one point inside the box. */
export function routesInView(routes: readonly RouteSource[], box: { south: number; west: number; north: number; east: number }): RouteSource[] {
  return routes.filter((route) =>
    route.lines.some((line) => line.some(([lon, lat]) => lat >= box.south && lat <= box.north && lon >= box.west && lon <= box.east)),
  )
}

/** The middle of a route's points, or null when it has none. */
export function routeCentre(route: RouteSource): { lat: number; lon: number } | null {
  const points = route.lines.flat()
  if (points.length === 0) return null
  const lon = points.reduce((sum, [x]) => sum + x, 0) / points.length
  const lat = points.reduce((sum, [, y]) => sum + y, 0) / points.length
  return { lat, lon }
}

/** The network of a line: its network tag, then its operator, or '' when neither is tagged. */
export function lineNetwork(route: RouteSource): string {
  const tags = lineHeader(route).tags
  return tags.network || tags.operator || ''
}

/** The order of the modes in a network: metro, then train, monorail, light rail and tram, then the rest. */
const MODE_ORDER = ['subway', 'train', 'monorail', 'light_rail', 'tram', 'bus', 'ferry']

/** A network's lines, in the order they are listed. The network name is '' for lines with no network. */
export interface NetworkGroup {
  network: string
  lines: RouteSource[][]
}

/**
 * The lines grouped by network: networks in name order, and inside each network the lines by mode
 * (in MODE_ORDER) and then by ref. Lines with no network come last, in one group.
 */
export function groupByNetwork(lines: readonly RouteSource[][]): NetworkGroup[] {
  const byNetwork = new Map<string, RouteSource[][]>()
  for (const line of lines) {
    const network = lineNetwork(line[0])
    byNetwork.set(network, [...(byNetwork.get(network) ?? []), line])
  }
  const modeRank = (mode: string | undefined) => {
    const at = MODE_ORDER.indexOf(mode ?? '')
    return at === -1 ? MODE_ORDER.length : at
  }
  const ref = (line: RouteSource[]) => lineHeader(line[0]).tags.ref ?? ''
  const groups = [...byNetwork.keys()]
    .filter((network) => network !== '')
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
    .map((network) => ({ network, lines: byNetwork.get(network) ?? [] }))
  if (byNetwork.has('')) groups.push({ network: '', lines: byNetwork.get('') ?? [] })
  for (const group of groups) {
    group.lines.sort(
      (a, b) =>
        modeRank(a[0].tags.route) - modeRank(b[0].tags.route) || ref(a).localeCompare(ref(b), undefined, { numeric: true, sensitivity: 'base' }),
    )
  }
  return groups
}
