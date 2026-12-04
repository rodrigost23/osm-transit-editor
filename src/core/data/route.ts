// A route as the editor shows it, and how it is made from the OSM objects it was loaded from.
// RouteRecord holds those objects (the source of truth, and what is saved). RouteSource is derived from it
// and is never edited or saved: an edit changes the objects, and the route is derived again.
import { centreOf, wayPoints, type LonLat } from '@/core/osm/geometry'
import { dataFromJson, dataToJson, getElement, keyOf, parseRefKey, putElement, refKey, type OsmData, type OsmElement, type OsmRelation, type RefKey, type Tags } from '@/core/osm/model'
import { isPlatformRole, isStopRole, isTrackWay, memberKind, TRACK_ROLES } from '@/core/osm/ptv2'

/** The OSM objects of one route: what the API gave for it, kept as it came. */
export interface RouteRecord {
  id: number
  /** The route relation with its member nodes and ways (relation/{id}/full). */
  data: OsmData
  /** The route_master that lists the route. Null when it has none (an orphan route). Missing when not checked. */
  master?: OsmRelation | null
  /** The stop_area relations that hold a stop or platform of the route, with their member objects. Missing when not checked. */
  stopAreas?: OsmData
}

/** A station or platform of a route, as one point. */
export interface Stop {
  /** Same key for the same stop on every route that serves it: the RefKey of the node or way. */
  key: RefKey
  name: string
  lat: number
  lon: number
  /** The OSM member role of the stop node, such as stop or stop_entry_only. */
  role?: string
}

/** A platform of a route: a way or node with the platform role, with its outline when it is a way. */
export interface Platform {
  /** The RefKey of the platform way or node. */
  key: RefKey
  name: string
  ref: string
  lat: number
  lon: number
  /** The outline of a platform way as [lon, lat] pairs. Missing for a platform node. */
  outline?: LonLat[]
}

/** The OSM route_master relation a route belongs to: its id and all its tags. */
export interface RouteMaster {
  id: number
  tags: Tags
}

/** A node or way member of a route relation, in the order the relation lists them. */
export interface RouteMember {
  type: 'node' | 'way'
  ref: number
  role: string
  /** The public_transport tag of the member object. Missing when the object was not loaded. */
  publicTransport?: string
  /** For a way: its node ids in order. Empty when the way was not loaded. */
  nodes?: number[]
}

/** A member of a station area: a stop or platform node or way, with its role in the area. */
export interface StopAreaMember {
  /** The RefKey of the member, as the keys of stops and platforms. */
  key: RefKey
  role: string
  /** The name tag of the member. Empty when it has none. */
  name?: string
  /** What the member is, from its tags, such as Platform or Stop position. */
  kind?: string
  /** Where the member is: the node, or the middle of the way. Missing when it was not loaded. */
  lat?: number
  lon?: number
  /** The outline of a way member as [lon, lat] pairs. Missing for a node. */
  outline?: LonLat[]
}

/** A public_transport=stop_area relation: the stops and platforms that make one station. */
export interface StopArea {
  id: number
  name: string
  members: StopAreaMember[]
}

/** A rail route, with its full line geometry as [lon, lat] pairs. Derived from a RouteRecord. */
export interface RouteSource {
  id: number
  tags: Tags
  lines: LonLat[][]
  /** The way of each line, in the same order as lines. */
  ways?: number[]
  /** Stations listed in the relation. */
  stops?: Stop[]
  /** Platforms listed in the relation. */
  platforms?: Platform[]
  /** The route_master the route is a member of. Null when it has none (an orphan route). Missing when not checked. */
  master?: RouteMaster | null
  /** The version of the relation on the server. */
  version?: number
  /** The node and way members, in relation order. */
  members?: RouteMember[]
  /** The station areas (public_transport=stop_area) that hold a stop or platform of the route. Missing when not checked. */
  stopAreas?: StopArea[]
  /** The OSM objects the route was derived from. Missing only for routes built by hand. */
  raw?: RouteRecord
}

/** The station area that holds a stop or platform, or undefined when none does. */
export function stopAreaOf(route: RouteSource, key: string): StopArea | undefined {
  return route.stopAreas?.find((area) => area.members.some((member) => member.key === key))
}

/** The stop area an object stands for or belongs to (a stop_area key r<id>, or a member of one), with the route that loaded it. Routes are tried in order. */
export function stopAreaOfObject(routes: readonly RouteSource[], key: string): { route: RouteSource; area: StopArea } | undefined {
  for (const route of routes) {
    const area = key.startsWith('r') ? route.stopAreas?.find((candidate) => `r${candidate.id}` === key) : stopAreaOf(route, key)
    if (area) return { route, area }
  }
  return undefined
}

/** A platform node, or a platform way with its outline and centre. Undefined when its geometry is missing. */
function platformOf(data: OsmData, type: 'node' | 'way', ref: number): Platform | undefined {
  if (type === 'node') {
    const node = data.nodes.get(ref)
    if (!node || !Number.isFinite(node.lat) || !Number.isFinite(node.lon)) return undefined
    return { key: refKey('node', ref), name: node.tags.name ?? '', ref: node.tags.ref ?? '', lat: node.lat, lon: node.lon }
  }
  const way = data.ways.get(ref)
  if (!way) return undefined
  const outline = wayPoints(data, way.nodes)
  const centre = centreOf(outline)
  if (!centre) return undefined
  return { key: refKey('way', ref), name: way.tags.name ?? '', ref: way.tags.ref ?? '', ...centre, outline: outline.length > 1 ? outline : undefined }
}

/** Builds a route from a relation's track ways and its stop nodes. Ways outside the requested area are included. */
export function relationRoute(data: OsmData, id: number): RouteSource {
  const relation = data.relations.get(id)
  if (!relation) throw new Error(`Relation ${id} is missing from the response`)
  const lines: LonLat[][] = []
  // The way each line comes from, in the same order, so routes of one line can share a way.
  const ways: number[] = []
  const stops: Stop[] = []
  const platforms: Platform[] = []
  const members: RouteMember[] = []
  for (const member of relation.members) {
    if (member.type === 'relation') continue
    const object = getElement(data, member.type, member.ref)
    const nodes = member.type === 'way' ? (data.ways.get(member.ref)?.nodes ?? []) : undefined
    members.push({ type: member.type, ref: member.ref, role: member.role, publicTransport: object?.tags.public_transport, ...(nodes && { nodes }) })
    if (member.type === 'node' && isStopRole(member.role)) {
      const node = data.nodes.get(member.ref)
      if (node && Number.isFinite(node.lat) && Number.isFinite(node.lon)) {
        stops.push({ key: refKey('node', member.ref), name: node.tags.name ?? '', lat: node.lat, lon: node.lon, role: member.role })
      }
      continue
    }
    if (isPlatformRole(member.role)) {
      const platform = platformOf(data, member.type, member.ref)
      if (platform) platforms.push(platform)
      continue
    }
    if (member.type !== 'way' || !TRACK_ROLES.has(member.role)) continue
    const way = data.ways.get(member.ref)
    if (!way || !isTrackWay(way.tags)) continue
    const line = wayPoints(data, way.nodes)
    if (line.length > 1) {
      lines.push(line)
      ways.push(member.ref)
    }
  }
  return { id, tags: relation.tags, lines, ways, stops, platforms, version: relation.version, members }
}

/** The route_master in the parent relations of a route, or null when there is none. Relations are read in id order. */
export function routeMasterOf(data: OsmData): OsmRelation | null {
  for (const id of [...data.relations.keys()].sort((a, b) => a - b)) {
    const relation = data.relations.get(id)!
    if (relation.tags.type === 'route_master') return relation
  }
  return null
}

/** The station areas in the data, in the order they were found, with what is known of each member. */
export function stopAreasOf(data: OsmData): StopArea[] {
  return [...data.relations.values()]
    .filter((relation) => relation.tags.public_transport === 'stop_area')
    .map((relation) => ({
      id: relation.id,
      name: relation.tags.name ?? '',
      members: relation.members.flatMap((member): StopAreaMember[] => {
        if (member.type === 'relation') return []
        const key = refKey(member.type, member.ref)
        const object = getElement(data, member.type, member.ref)
        const result: StopAreaMember = { key, role: member.role, name: object?.tags.name ?? '', kind: memberKind(object?.tags) }
        if (object?.type === 'node' && Number.isFinite(object.lat)) return [{ ...result, lat: object.lat, lon: object.lon }]
        if (object?.type === 'way') {
          const outline = wayPoints(data, object.nodes)
          const centre = centreOf(outline)
          if (centre) return [{ ...result, ...centre, outline }]
        }
        return [result]
      }),
    }))
}

/** The route the editor shows for a record. */
export function deriveRoute(record: RouteRecord): RouteSource {
  const route = relationRoute(record.data, record.id)
  if (record.master !== undefined) route.master = record.master ? { id: record.master.id, tags: record.master.tags } : null
  if (record.stopAreas) route.stopAreas = stopAreasOf(record.stopAreas)
  route.raw = record
  return route
}

/** The object of a record with this key, wherever the record holds it. */
export function recordElement(record: RouteRecord, key: RefKey): OsmElement | undefined {
  const ref = parseRefKey(key)
  if (!ref) return undefined
  if (ref.type === 'relation' && record.master?.id === ref.id) return record.master
  return getElement(record.data, ref.type, ref.id) ?? (record.stopAreas && getElement(record.stopAreas, ref.type, ref.id))
}

/** The route relation of a record. */
export function routeRelation(record: RouteRecord): OsmRelation | undefined {
  return record.data.relations.get(record.id)
}

function replaceIn(data: OsmData, replacements: ReadonlyMap<RefKey, OsmElement>): OsmData | undefined {
  let copy: OsmData | undefined
  for (const [key, element] of replacements) {
    if (getElement(data, element.type, element.id) === undefined || keyOf(element) !== key) continue
    copy ??= { nodes: new Map(data.nodes), ways: new Map(data.ways), relations: new Map(data.relations) }
    putElement(copy, element)
  }
  return copy
}

/**
 * The record with some of its objects replaced, such as edited copies or copies this editor saved. Objects the
 * record does not hold are ignored. The same record is returned when nothing is replaced.
 */
export function withReplaced(record: RouteRecord, replacements: ReadonlyMap<RefKey, OsmElement>): RouteRecord {
  if (replacements.size === 0) return record
  const data = replaceIn(record.data, replacements)
  const stopAreas = record.stopAreas && replaceIn(record.stopAreas, replacements)
  const master = record.master ? replacements.get(refKey('relation', record.master.id)) : undefined
  if (!data && !stopAreas && !master) return record
  return {
    ...record,
    data: data ?? record.data,
    ...(stopAreas && { stopAreas }),
    ...(master?.type === 'relation' && { master }),
  }
}

/** Plain JSON for the store. */
export function recordToJson(record: RouteRecord): unknown {
  return {
    id: record.id,
    elements: dataToJson(record.data),
    ...(record.master !== undefined && { master: record.master }),
    ...(record.stopAreas && { stopAreas: dataToJson(record.stopAreas) }),
  }
}

/** Reads what recordToJson wrote. Undefined when the value is not a saved record. */
export function recordFromJson(value: unknown): RouteRecord | undefined {
  const saved = value as { id?: unknown; elements?: unknown; master?: OsmRelation | null; stopAreas?: unknown } | null
  if (!saved || typeof saved.id !== 'number' || !Array.isArray(saved.elements)) return undefined
  const record: RouteRecord = { id: saved.id, data: dataFromJson(saved.elements) }
  if (!record.data.relations.has(record.id)) return undefined
  if (saved.master !== undefined) record.master = saved.master
  if (saved.stopAreas !== undefined) record.stopAreas = dataFromJson(saved.stopAreas)
  return record
}

/** The route relation, as an object that can be edited. Routes built by hand get one made from what they show. */
export function routeElement(route: RouteSource): OsmRelation {
  const relation = route.raw && routeRelation(route.raw)
  if (relation) return relation
  return { type: 'relation', id: route.id, tags: route.tags, ...(route.version !== undefined && { version: route.version }), members: (route.members ?? []).map(({ type, ref, role }) => ({ type, ref, role })) }
}

/** The route_master relation of a route, as an object that can be edited, or null when it has none. */
export function masterElement(route: RouteSource): OsmRelation | null {
  if (route.raw?.master) return route.raw.master
  return route.master ? { type: 'relation', id: route.master.id, tags: route.master.tags, members: [] } : null
}

/** Whether the route was derived from a record that holds this object. */
export function routeHolds(route: RouteSource, key: RefKey): boolean {
  return route.raw !== undefined && recordElement(route.raw, key) !== undefined
}

/**
 * The route to show with pending edits: derived again from its record, with the edited copy of each object that has
 * one. `pending` gives the copy to show for an object's server copy, or undefined when it has no edit. The same
 * route is returned when none of its objects is edited.
 */
export function withPending(route: RouteSource, keys: Iterable<RefKey>, pending: (server: OsmElement) => OsmElement | undefined): RouteSource {
  if (!route.raw) return route
  const replacements = new Map<RefKey, OsmElement>()
  for (const key of keys) {
    const server = recordElement(route.raw, key)
    const edited = server && pending(server)
    if (edited) replacements.set(key, edited)
  }
  return replacements.size === 0 ? route : deriveRoute(withReplaced(route.raw, replacements))
}
