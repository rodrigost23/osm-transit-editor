import { resolveColour } from './colour'
import { groupLines, lineKey } from './lines'
import { profileParts, smoothOffsets } from './lanes'
import { laneProfiles, type Run } from './parallel'

/** A station or platform of a route, as one point. */
export interface Stop {
  /** Same key for the same stop on every route that serves it: "n" + node id, or "w" + way id. */
  key: string
  name: string
  lat: number
  lon: number
  /** The OSM member role of the stop node, such as stop or stop_entry_only. Missing in older data. */
  role?: string
}

/** A platform of a route: a way or node with the platform role, with its outline when it is a way. */
export interface Platform {
  /** "w" + way id, or "n" + node id. */
  key: string
  name: string
  ref: string
  lat: number
  lon: number
  /** The outline of a platform way as [lon, lat] pairs. Missing for a platform node. */
  outline?: [number, number][]
}

/** The OSM route_master relation a route belongs to: its id and all its tags. */
export interface RouteMaster {
  id: number
  tags: Record<string, string>
}

/** A node or way member of a route relation, in the order the relation lists them. */
export interface RouteMember {
  type: 'node' | 'way'
  ref: number
  role: string
  /** The public_transport tag of the member object. Missing when the object was not loaded. */
  publicTransport?: string
  /** For a way: its node ids in order. Empty when the way was not loaded. Missing in data saved by older versions. */
  nodes?: number[]
}

/** A rail route, with its full line geometry as [lon, lat] pairs. */
export interface RouteSource {
  id: number
  tags: Record<string, string>
  lines: [number, number][][]
  /** The way of each line, in the same order as lines. Missing in data saved by older versions. */
  ways?: number[]
  /** Stations listed in the relation. Missing in data saved by older versions. */
  stops?: Stop[]
  /** Platforms listed in the relation. Missing in data saved by older versions. */
  platforms?: Platform[]
  /** The route_master the route is a member of. Null when it has none (an orphan route). Missing when not checked. */
  master?: RouteMaster | null
  /** The version of the relation on the server. Missing in data saved by older versions. */
  version?: number
  /** The node and way members, in relation order. Missing in data saved by older versions. */
  members?: RouteMember[]
  /** The station areas (public_transport=stop_area) that hold a stop or platform of the route. Missing when not checked. */
  stopAreas?: StopArea[]
}

/** A member of a station area: a stop or platform node or way, with its role in the area. */
export interface StopAreaMember {
  /** "n" + node id, or "w" + way id, as the keys of stops and platforms. */
  key: string
  role: string
  /** The name tag of the member. Empty when it has none. Missing in data saved by older versions. */
  name?: string
  /** What the member is, from its tags, such as Platform or Stop position. Missing in data saved by older versions. */
  kind?: string
  /** Where the member is: the node, or the middle of the way. Missing in data saved by older versions. */
  lat?: number
  lon?: number
  /** The outline of a way member as [lon, lat] pairs. Missing for a node. */
  outline?: [number, number][]
}

/** A public_transport=stop_area relation: the stops and platforms that make one station. */
export interface StopArea {
  id: number
  name: string
  members: StopAreaMember[]
}

/** The station area that holds a stop or platform, or undefined when none does. */
export function stopAreaOf(route: RouteSource, key: string): StopArea | undefined {
  return route.stopAreas?.find((area) => area.members.some((member) => member.key === key))
}

export interface PointFeature {
  type: 'Feature'
  geometry: { type: 'Point'; coordinates: [number, number] }
  properties: Record<string, string | string[]>
}

export interface PointCollection {
  type: 'FeatureCollection'
  features: PointFeature[]
}

export interface RouteProperties {
  relationId: number
  ref: string
  name: string
  operator: string
  colour: string
  colourValid: boolean
  /** The line the route belongs to, as lineKey: ref, network and operator. */
  lineKey: string
}

export interface RouteFeature {
  type: 'Feature'
  id: number
  geometry: { type: 'MultiLineString'; coordinates: [number, number][][] }
  properties: RouteProperties
}

export interface RouteCollection {
  type: 'FeatureCollection'
  features: RouteFeature[]
}

/** Remembers what was last drawn, so routes with the same ids and tags are not sent to the map again. */
export class RouteChangeTracker {
  private lastKey: string | undefined

  /** The collection to draw, or null when it holds the same routes as the last one drawn. */
  next(routes: readonly RouteSource[]): RouteCollection | null {
    const sorted = [...routes].sort((a, b) => a.id - b.id)
    const key = sorted.map((route) => `${route.id}:${JSON.stringify(route.tags)}:${JSON.stringify(route.master?.tags ?? null)}`).join(',')
    if (key === this.lastKey) return null
    this.lastKey = key
    return routesToGeoJSON(sorted)
  }

  reset(): void {
    this.lastKey = undefined
  }
}

/** The main route of each line that has a drawn line, with the line's colour: the routes capsules are built from. */
function mainRoutesDrawn(routes: readonly RouteSource[]): { colour: string; route: RouteSource; drawn: [number, number][][] }[] {
  const mains: { colour: string; route: RouteSource; drawn: [number, number][][] }[] = []
  for (const group of groupLines(routes)) {
    const route = mainRoute(group)
    if (route && route.lines.length > 0) {
      mains.push({ colour: resolveColour(lineColourTag(group)).colour, route, drawn: route.lines.filter((line) => line.length >= 2) })
    }
  }
  return mains
}

/** The name of the image of a capsule: one dot per line, in line order. */
export function pillImageName(colours: readonly string[]): string {
  return `station-pill-${colours.join('-')}`
}

/** The name of the image of a station dot in the given colours, the line drawn on top. */
export function dotImageName(colours: readonly string[]): string {
  return `dot-${colours.join('-')}`
}

/** Stops closer than this, in metres, belong to the same station, whatever their names. */
export const STATION_RADIUS_METRES = 150

/**
 * The station of each stop, as the key of one stop of the station. Stops within STATION_RADIUS_METRES of
 * each other are joined, transitively, so a station on several tracks or in several modes is one station.
 * Names are not compared: the same station can carry different names in different modes.
 */
export function stationClusters(routes: readonly RouteSource[]): Map<string, string> {
  const stops = new Map<string, Stop>()
  for (const route of routes) for (const stop of route.stops ?? []) if (!stops.has(stop.key)) stops.set(stop.key, stop)
  const parent = new Map<string, string>()
  const root = (key: string): string => {
    let current = key
    while (parent.get(current) !== current) current = parent.get(current)!
    parent.set(key, current)
    return current
  }
  // Stops are bucketed in squares of the join distance, so each stop is compared with its neighbours only.
  const meanLat = [...stops.values()].reduce((sum, stop) => sum + stop.lat, 0) / Math.max(1, stops.size)
  const cellOf = (stop: Stop): string => {
    const x = Math.floor((stop.lon * 111_320 * Math.cos((meanLat * Math.PI) / 180)) / STATION_RADIUS_METRES)
    const y = Math.floor((stop.lat * 110_574) / STATION_RADIUS_METRES)
    return `${x},${y}`
  }
  const buckets = new Map<string, Stop[]>()
  for (const stop of stops.values()) {
    parent.set(stop.key, stop.key)
    const cell = cellOf(stop)
    buckets.set(cell, [...(buckets.get(cell) ?? []), stop])
  }
  for (const stop of stops.values()) {
    const [x, y] = cellOf(stop).split(',').map(Number)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const other of buckets.get(`${x + dx},${y + dy}`) ?? []) {
          if (other.key <= stop.key) continue
          if (metresBetween([stop.lon, stop.lat], [other.lon, other.lat]) > STATION_RADIUS_METRES) continue
          const [a, b] = [root(stop.key), root(other.key)]
          if (a !== b) parent.set(a > b ? a : b, a > b ? b : a)
        }
      }
    }
  }
  return new Map([...stops.keys()].map((key) => [key, root(key)]))
}

/** The name of each station: the name of its first named stop, in route id order, without the direction. */
function stationNames(routes: readonly RouteSource[], clusterOf: Map<string, string>): Map<string, string> {
  const names = new Map<string, string>()
  for (const route of [...routes].sort((a, b) => a.id - b.id)) {
    for (const stop of route.stops ?? []) {
      const station = clusterOf.get(stop.key)
      if (station && stop.name && !names.has(station)) names.set(station, stationName(stop.name))
    }
  }
  return names
}

/**
 * One point per station: its first stop, in the colour of the first route (by id) that serves it. Stops
 * of one station on different tracks are joined by stationClusters. `primary` is true on that first stop
 * only, for the zoomed-out view, where one dot per station is enough. `label` is the station name, on the
 * same stop. `pill` is true when two or more lines have the station in their main route: it is then drawn as a
 * capsule, and its dot is hidden.
 */
export function stopsToGeoJSON(routes: readonly RouteSource[]): PointCollection {
  const clusterOf = stationClusters(routes)
  const seenKeys = new Set<string>()
  const seenStations = new Set<string>()
  const linesAt = new Map<string, Set<string>>()
  // The colours of the lines that serve each stop itself, in the order the lines are drawn: the last one
  // is on top. Stops of one station on different tracks are different stops, each with its own colour.
  const coloursAtStop = new Map<string, string[]>()
  const linesAtStop = new Map<string, Set<string>>()
  const nameAt = stationNames(routes, clusterOf)
  // A station has a capsule when two or more lines have it in their main route: the same rule as sharedStationsToGeoJSON.
  const mainLinesAt = new Map<string, Set<string>>()
  for (const { route } of mainRoutesDrawn(routes)) {
    for (const stop of route.stops ?? []) {
      const station = clusterOf.get(stop.key)!
      mainLinesAt.set(station, (mainLinesAt.get(station) ?? new Set()).add(lineKey(route)))
    }
  }
  for (const route of routes) {
    const { colour } = resolveColour(route.tags.colour)
    for (const stop of route.stops ?? []) {
      const station = clusterOf.get(stop.key)!
      linesAt.set(station, (linesAt.get(station) ?? new Set()).add(lineKey(route)))
      const colours = coloursAtStop.get(stop.key) ?? []
      if (!colours.includes(colour)) colours.push(colour)
      coloursAtStop.set(stop.key, colours)
      linesAtStop.set(stop.key, (linesAtStop.get(stop.key) ?? new Set()).add(lineKey(route)))
    }
  }
  const features: PointFeature[] = []
  for (const route of [...routes].sort((a, b) => a.id - b.id)) {
    const { colour } = resolveColour(route.tags.colour)
    for (const stop of route.stops ?? []) {
      if (seenKeys.has(stop.key)) continue
      seenKeys.add(stop.key)
      const station = clusterOf.get(stop.key)!
      const firstOfStation = !seenStations.has(station)
      seenStations.add(station)
      const name = nameAt.get(station) ?? ''
      const lines = [...(linesAt.get(station) ?? [])]
      const coordinates: [number, number] = [stop.lon, stop.lat]
      // The dot is in the colour of the line drawn on top where the lines share the stop.
      const topColour = (coloursAtStop.get(stop.key) ?? [colour]).at(-1)!
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates },
        properties: {
          name,
          label: firstOfStation ? name : '',
          primary: String(firstOfStation),
          pill: String((mainLinesAt.get(station)?.size ?? 0) >= 2),
          colour,
          lines,
          stopLines: [...(linesAtStop.get(stop.key) ?? [])],
          colours: [topColour],
          image: dotImageName([topColour]),
        },
      })
    }
  }
  return { type: 'FeatureCollection', features }
}

/**
 * The name of a station, without the direction some stops carry, such as "Cardeal Arcoverde - Sentido
 * Uruguai". Stops of one station share the name, so they are drawn once.
 */
export function stationName(name: string): string {
  return name.replace(/\s+-\s+Sentido\b.*$/i, '').trim()
}

/** Black or white, whichever reads better on a hex colour from resolveColour. */
export function contrastText(colour: string): '#000000' | '#ffffff' {
  const hex = colour.slice(1)
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16))
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#000000' : '#ffffff'
}

const MODE_LABELS: Record<string, string> = {
  subway: 'Metro',
  light_rail: 'Light rail',
  tram: 'Tram',
  train: 'Train',
  bus: 'Bus',
  ferry: 'Ferry',
  monorail: 'Monorail',
}

/** A short name for the mode of a route, from its route tag. Unknown modes show the tag itself. */
export function modeLabel(route: RouteSource): string {
  return modeName(route.tags.route ?? '')
}

/** A short name for a value of the route tag. Unknown values show the value itself. */
export function modeName(mode: string): string {
  return MODE_LABELS[mode] ?? mode
}

export interface OverviewFeature {
  type: 'Feature'
  geometry: { type: 'LineString'; coordinates: [number, number][] }
  properties: RouteProperties & {
    /** Screen offset, in pixels, of the lane the line runs in on its track: 0 when the line is alone there. */
    offset: number
  }
}

export interface OverviewCollection {
  type: 'FeatureCollection'
  features: OverviewFeature[]
}

/** Length in degrees, with longitude scaled by the cosine of the latitude. Only compared, never shown. */
function lineLength(line: readonly [number, number][]): number {
  let total = 0
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1]
    const [x1, y1] = line[i]
    const cos = Math.cos(((y0 + y1) / 2) * (Math.PI / 180))
    total += Math.hypot((x1 - x0) * cos, y1 - y0)
  }
  return total
}

/**
 * The one route that draws a line in the zoomed-out view: the longest of its routes, the lowest id on a tie.
 * Its branches and the other direction's variants are left out, so each line is drawn once.
 */
export function mainRoute(group: readonly RouteSource[]): RouteSource | undefined {
  let best: RouteSource | undefined
  let bestLength = -1
  for (const route of group) {
    const length = route.lines.reduce((sum, line) => sum + lineLength(line), 0)
    if (length > bestLength) {
      best = route
      bestLength = length
    }
  }
  return best
}

/** How many routes each way belongs to. */
function sharedWayCounts(routes: readonly RouteSource[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const route of routes) {
    for (const way of new Set(route.ways ?? [])) counts.set(way, (counts.get(way) ?? 0) + 1)
  }
  return counts
}

/** The point on the drawn lines nearest to a station, in the screen frame used for the track angle. */
function nearestDrawnPoint(lines: [number, number][][], point: [number, number]): [number, number] {
  const [lon, lat] = point
  const cos = Math.cos((lat * Math.PI) / 180)
  const project = ([x, y]: [number, number]): [number, number] => [x * cos, -y]
  const [px, py] = project([lon, lat])
  let best = { distance: Infinity, x: px, y: py }
  for (const line of lines) {
    for (let at = 0; at + 1 < line.length; at++) {
      const [ax, ay] = project(line[at])
      const [bx, by] = project(line[at + 1])
      const dx = bx - ax
      const dy = by - ay
      const length2 = dx * dx + dy * dy
      const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2))
      const x = ax + t * dx
      const y = ay + t * dy
      const distance = (px - x) ** 2 + (py - y) ** 2
      if (distance < best.distance) best = { distance, x, y }
    }
  }
  return [best.x / cos, -best.y]
}

/**
 * The colour tag of a line on the map: its route_master's colour when the master has one, otherwise its first
 * route's. The routes of one line are drawn in this colour, so editing a route that is not first still shows.
 */
export function lineColourTag(group: readonly RouteSource[]): string | undefined {
  return group[0].master?.tags.colour || group[0].tags.colour
}

/**
 * The track pieces of a line drawn in the zoomed-out view. The main route comes first, then the other routes
 * of the line, so a route that runs a different way (the other direction, or a branch) is drawn too. A way that
 * several routes share is drawn once. Routes without their ways are only drawn when they are the main route.
 */
function overviewPieces(group: readonly RouteSource[]): { coordinates: [number, number][]; way: number | undefined }[] {
  const main = mainRoute(group)
  if (!main) return []
  const seen = new Set<number>()
  const pieces: { coordinates: [number, number][]; way: number | undefined }[] = []
  for (const route of [main, ...group.filter((other) => other !== main)]) {
    if (!route.ways && route !== main) continue
    route.lines.forEach((line, index) => {
      if (line.length < 2) return
      const way = route.ways?.[index]
      if (way !== undefined) {
        if (seen.has(way)) return
        seen.add(way)
      }
      pieces.push({ coordinates: line, way })
    })
  }
  return pieces
}

/**
 * The lines of the zoomed-out view: the routes of each line, one piece per way. Pieces of different lines
 * that run along one track, within a few pixels, are put in parallel lanes, side by side, in a fixed order.
 * A line moves between lanes along a short ramp, where its neighbours on the track change.
 */
export function linesToGeoJSON(routes: readonly RouteSource[], zoom = 12): OverviewCollection {
  const parts: { first: RouteSource; colour: string; valid: boolean; coordinates: [number, number][]; way: number | undefined }[] = []
  for (const group of groupLines(routes)) {
    const { colour, valid } = resolveColour(lineColourTag(group))
    for (const piece of overviewPieces(group)) {
      parts.push({ first: group[0], colour, valid, coordinates: piece.coordinates, way: piece.way })
    }
  }
  const runs: Run[] = parts.map((part) => ({ line: lineKey(part.first), colour: part.colour, coordinates: part.coordinates, way: part.way }))
  // The offset of each piece along its length, to the right of its own direction.
  const profiles = laneProfiles(runs, zoom)
  // Where two pieces of a line meet, each looks at the lane the other is in, so the line changes lane
  // smoothly across the joint instead of jumping. A piece drawn the other way round at the joint has its
  // right on the other side, so its offset is turned over.
  const ends = new Map<string, { piece: number; offset: number; atStart: boolean }[]>()
  const endKey = (index: number, point: [number, number]) => `${runs[index].line}|${point[0]},${point[1]}`
  parts.forEach((part, index) => {
    const profile = profiles[index]
    const firstPoint = part.coordinates[0]
    const lastPoint = part.coordinates[part.coordinates.length - 1]
    for (const [point, offset, atStart] of [[firstPoint, profile[0], true], [lastPoint, profile[profile.length - 1], false]] as const) {
      const key = endKey(index, point)
      ends.set(key, [...(ends.get(key) ?? []), { piece: index, offset, atStart }])
    }
  })
  const beyond = (index: number, point: [number, number], own: number, atStart: boolean) => {
    const others = (ends.get(endKey(index, point)) ?? []).filter((end) => end.piece !== index)
    // Pieces meeting at a joint run the same way through it when one starts where the other ends.
    return others.length === 0 ? own : others.reduce((sum, end) => sum + (end.atStart !== atStart ? end.offset : -end.offset), 0) / others.length
  }
  const features: OverviewFeature[] = parts.flatMap((part, index) => {
    const first = part.first
    const profile = profiles[index]
    const last = part.coordinates[part.coordinates.length - 1]
    const smooth = smoothOffsets(
      profile,
      beyond(index, part.coordinates[0], profile[0], true),
      beyond(index, last, profile[profile.length - 1], false),
    )
    return profileParts(part.coordinates, zoom, smooth).map((piece) => ({
      type: 'Feature' as const,
      geometry: { type: 'LineString' as const, coordinates: piece.coordinates },
      properties: {
        relationId: first.id,
        lineKey: lineKey(first),
        ref: first.tags.ref ?? '',
        name: first.tags.name ?? '',
        operator: first.tags.operator ?? '',
        colour: part.colour,
        colourValid: part.valid,
        offset: piece.offset,
      },
    }))
  })
  return { type: 'FeatureCollection', features }
}

export interface SharedStationProperties {
  /** The colours of the first two lines that serve the station, in line order. */
  colourA: string
  colourB: string
  /** The colours of the lines that serve the station, in line order: the dots of its capsule. */
  colours: string[]
  /** The name of the station's shape image, from its colours. */
  image: string
  /** The line keys of every line serving the station, as in stopsToGeoJSON. */
  lines: string[]
  /** Screen angle, in degrees, of the line across the track: the long side of the station's shape. */
  angle: number
}

/**
 * Stations served by more than one line, for the zoomed-out view. The shape is drawn across the
 * tracks, so it is rotated to the track's direction at the station. Lines are taken from the main
 * route of each line, as in linesToGeoJSON.
 */
export function sharedStationsToGeoJSON(routes: readonly RouteSource[], zoom = 12): {
  type: 'FeatureCollection'
  features: { type: 'Feature'; geometry: { type: 'Point'; coordinates: [number, number] }; properties: SharedStationProperties }[]
} {
  const mains = mainRoutesDrawn(routes)

  // Each station, from the same clusters as stopsToGeoJSON, with the lines that serve it and the drawn lines of each.
  // The station sits at the centre of its stops.
  const clusterOf = stationClusters(routes)
  const stations = new Map<string, { stops: Set<string>; lat: number; lon: number; lines: Map<number, { colour: string; drawn: [number, number][][] }> }>()
  mains.forEach(({ colour, drawn }, line) => {
    for (const stop of mains[line].route.stops ?? []) {
      const identity = clusterOf.get(stop.key)!
      const station = stations.get(identity) ?? { stops: new Set<string>(), lat: 0, lon: 0, lines: new Map() }
      if (!station.stops.has(stop.key)) {
        station.stops.add(stop.key)
        station.lat += stop.lat
        station.lon += stop.lon
      }
      if (!station.lines.has(line)) station.lines.set(line, { colour, drawn })
      stations.set(identity, station)
    }
  })
  const names = stationNames(routes, clusterOf)
  for (const station of stations.values()) {
    station.lat /= station.stops.size
    station.lon /= station.stops.size
  }

  const features = []
  for (const [identity, station] of stations.entries()) {
    if (station.lines.size < 2) continue
    const served = [...station.lines.keys()]
    const [first, last] = [station.lines.get(served[0])!, station.lines.get(served.at(-1)!)!]
    const colours = served.map((line) => station.lines.get(line)!.colour)
    // Each end of the shape sits on the drawn line of its colour, so the axis runs from the first line to the last.
    const a = nearestDrawnPoint(first.drawn, [station.lon, station.lat])
    const b = nearestDrawnPoint(last.drawn, [station.lon, station.lat])
    const midLon = (a[0] + b[0]) / 2
    const midLat = (a[1] + b[1]) / 2
    const cos = Math.cos((midLat * Math.PI) / 180)
    const dx = (b[0] - a[0]) * cos
    const dy = -(b[1] - a[1])
    const separation = Math.hypot(dx, dy)
    const unitsPerPixel = (360 / (512 * 2 ** zoom)) * cos
    // The two lines coincide where they share one lane: the axis is then across the track, from the track itself.
    // Only the routes that stop here give the direction: the others may pass nearby on another track.
    const angle =
      separation < unitsPerPixel / 2
        ? trackAngle(served.map((line) => mains[line].route), station.lon, station.lat)
        : (Math.atan2(dy, dx) * 180) / Math.PI
    features.push({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [midLon, midLat] as [number, number] },
      properties: {
        colourA: first.colour,
        colourB: last.colour,
        colours,
        image: pillImageName(colours),
        name: names.get(identity) ?? '',
        angle,
        lines: [...station.lines.keys()].map((line) => lineKey(mains[line].route)),
      },
    })
  }
  return { type: 'FeatureCollection', features }
}

/**
 * The screen angle, in degrees, of the line across the track at a point: the direction of the nearest
 * vertex of the routes, turned a quarter turn. Zero when no direction is known.
 */
function trackAngle(
  routes: readonly RouteSource[],
  lon: number,
  lat: number,
): number {
  let best: { distance: number; dx: number; dy: number } | undefined
  for (const route of routes) {
    route.lines.forEach((line) => {
      line.forEach(([x, y], at) => {
        const distance = (x - lon) ** 2 + (y - lat) ** 2
        if (best && distance >= best.distance) return
        const prev = line[Math.max(0, at - 1)]
        const next = line[Math.min(line.length - 1, at + 1)]
        best = { distance, dx: (next[0] - prev[0]), dy: (next[1] - prev[1]) }
      })
    })
  }
  if (!best || (best.dx === 0 && best.dy === 0)) return 0
  // Screen y points down, and east is scaled by the cosine of the latitude.
  const tx = best.dx * Math.cos((lat * Math.PI) / 180)
  const ty = -best.dy
  return (Math.atan2(tx, -ty) * 180) / Math.PI
}

/** One MultiLineString feature per route that has at least one line. */
export function routesToGeoJSON(routes: readonly RouteSource[]): RouteCollection {
  return {
    type: 'FeatureCollection',
    features: routes.flatMap((route) => {
      if (route.lines.length === 0) return []
      const { colour, valid } = resolveColour(route.tags.colour)
      return [
        {
          type: 'Feature' as const,
          id: route.id,
          geometry: { type: 'MultiLineString' as const, coordinates: route.lines },
          properties: {
            relationId: route.id,
            lineKey: lineKey(route),
            ref: route.tags.ref ?? '',
            name: route.tags.name ?? '',
            operator: route.tags.operator ?? '',
            colour,
            colourValid: valid,
          },
        },
      ]
    }),
  }
}

export interface LineFeature {
  type: 'Feature'
  geometry: { type: 'LineString'; coordinates: [number, number][] }
  properties: { colour: string; lines?: string[] }
}

export interface LineFeatureCollection {
  type: 'FeatureCollection'
  features: LineFeature[]
}

/** Metres between two [lon, lat] points, on a flat approximation that is good at station scale. */
function metresBetween(a: [number, number], b: [number, number]): number {
  const dy = (b[1] - a[1]) * 110_574
  const dx = (b[0] - a[0]) * 111_320 * Math.cos((a[1] * Math.PI) / 180)
  return Math.hypot(dx, dy)
}

/** The platforms of a route that belong to a stop's station: those standing within STATION_RADIUS_METRES of the stop. */
export function platformsOfStop(route: RouteSource, stop: Stop): Platform[] {
  return (route.platforms ?? []).filter((platform) => metresBetween([platform.lon, platform.lat], [stop.lon, stop.lat]) <= STATION_RADIUS_METRES)
}

export interface PolygonFeature {
  type: 'Feature'
  geometry: { type: 'Polygon'; coordinates: [number, number][][] }
  properties: { colour: string; lines?: string[] }
}

export interface PolygonFeatureCollection {
  type: 'FeatureCollection'
  features: PolygonFeature[]
}

/** A platform outline that closes on itself: a closed way, drawn as an area. */
function isClosed(outline: [number, number][]): boolean {
  if (outline.length < 4) return false
  const first = outline[0]
  const last = outline[outline.length - 1]
  return first[0] === last[0] && first[1] === last[1]
}

/**
 * The platform outlines of the routes, once for each line that lists the platform, in that line's colour, so the
 * platform shows in the colour of the line that is selected. Platform nodes have no outline and are left out.
 */
function platformOutlines(routes: readonly RouteSource[]): { outline: [number, number][]; colour: string; lines: string[] }[] {
  const colours = new Map<string, string>()
  const seen = new Set<string>()
  const outlines: { outline: [number, number][]; colour: string; lines: string[] }[] = []
  for (const route of [...routes].sort((a, b) => a.id - b.id)) {
    const line = lineKey(route)
    if (!colours.has(line)) colours.set(line, resolveColour(route.master?.tags.colour || route.tags.colour).colour)
    for (const platform of route.platforms ?? []) {
      const id = `${platform.key}|${line}`
      if (!platform.outline || seen.has(id)) continue
      seen.add(id)
      outlines.push({ outline: platform.outline, colour: colours.get(line) as string, lines: [line] })
    }
  }
  return outlines
}

/** One line per open platform outline, drawn beside the track. Closed outlines are areas, see platformAreasToGeoJSON. */
export function platformsToGeoJSON(routes: readonly RouteSource[]): LineFeatureCollection {
  const features: LineFeature[] = platformOutlines(routes)
    .filter(({ outline }) => !isClosed(outline))
    .map(({ outline, colour, lines }) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: outline }, properties: { colour, lines } }))
  return { type: 'FeatureCollection', features }
}

/** One filled area per closed platform outline, in the colour of the route that lists it first. */
export function platformAreasToGeoJSON(routes: readonly RouteSource[]): PolygonFeatureCollection {
  const features: PolygonFeature[] = platformOutlines(routes)
    .filter(({ outline }) => isClosed(outline))
    .map(({ outline, colour, lines }) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [outline] }, properties: { colour, lines } }))
  return { type: 'FeatureCollection', features }
}

/** What one station shows in each route of its line: the stops and platforms it has there. */
export interface StationDetails {
  /** The stop of each other route of the line at the same station, with that route. */
  otherStops: { route: RouteSource; stop: Stop }[]
  /** The platforms of the selected route at the station. */
  platforms: Platform[]
  /** The platforms of the other routes at the station that the selected route does not list, with their route. */
  otherPlatforms: { route: RouteSource; platform: Platform }[]
}

/** The stops and platforms of a station in the routes of its line. Routes are the line's variants, one per direction. */
export function stationDetails(variants: readonly RouteSource[], route: RouteSource, stop: Stop): StationDetails {
  const otherStops: StationDetails['otherStops'] = []
  const otherPlatforms: StationDetails['otherPlatforms'] = []
  const listed = new Set(platformsOfStop(route, stop).map((platform) => platform.key))
  for (const other of variants) {
    if (other.id === route.id) continue
    // The nearest stop of the other route within the station's radius is the same station.
    const match = (other.stops ?? [])
      .map((candidate) => ({ candidate, metres: metresBetween([candidate.lon, candidate.lat], [stop.lon, stop.lat]) }))
      .filter(({ metres }) => metres <= STATION_RADIUS_METRES)
      .sort((a, b) => a.metres - b.metres)[0]?.candidate
    if (match) otherStops.push({ route: other, stop: match })
    for (const platform of platformsOfStop(other, stop)) {
      if (!listed.has(platform.key)) otherPlatforms.push({ route: other, platform })
    }
  }
  return { otherStops, platforms: platformsOfStop(route, stop), otherPlatforms }
}

/**
 * The routes with only the lines that no other line uses: the parts that get a casing. A way shared by
 * several lines carries no casing, so no light outline shows around a lane.
 */
export function unsharedRoutes(routes: readonly RouteSource[]): RouteSource[] {
  const counts = sharedWayCounts(routes)
  return routes.map((route) => ({
    ...route,
    lines: route.lines.filter((_, at) => {
      const way = route.ways?.[at]
      return way === undefined || (counts.get(way) ?? 0) < 2
    }),
  }))
}

/** How a station entrance may be used, from the member role. */
export type EntranceUse = 'entry' | 'exit' | 'both'

export function entranceUse(role: string | undefined): EntranceUse {
  if (role?.endsWith('entry_only')) return 'entry'
  if (role?.endsWith('exit_only')) return 'exit'
  return 'both'
}

/** The entrances of the station area that holds the stop, as points with the icon that shows how they can be used. */
export function stationEntrancesToGeoJSON(route: RouteSource, stop: Stop): PointCollection {
  const area = stopAreaOf(route, stop.key)
  const features: PointFeature[] = (area?.members ?? [])
    .filter((member) => member.kind === 'Entrance' && member.lat !== undefined && member.lon !== undefined)
    .map((member) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [member.lon as number, member.lat as number] },
      properties: { icon: `entrance-${entranceUse(member.role)}`, name: member.name ?? '' },
    }))
  return { type: 'FeatureCollection', features }
}

/** The box around everything the station has on the map: its stops, platforms and the members of its area, as [[west, south], [east, north]]. */
export function stationExtent(route: RouteSource, stop: Stop, details: StationDetails): [[number, number], [number, number]] {
  const points: [number, number][] = [[stop.lon, stop.lat]]
  for (const other of details.otherStops) points.push([other.stop.lon, other.stop.lat])
  const platforms = [...details.platforms, ...details.otherPlatforms.map((item) => item.platform)]
  for (const platform of platforms) points.push(...(platform.outline?.length ? platform.outline : [[platform.lon, platform.lat] as [number, number]]))
  for (const member of stopAreaOf(route, stop.key)?.members ?? []) {
    if (member.outline?.length) points.push(...member.outline)
    else if (member.lat !== undefined && member.lon !== undefined) points.push([member.lon, member.lat])
  }
  const lons = points.map((point) => point[0])
  const lats = points.map((point) => point[1])
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]]
}
