// Checks the members of a route relation: their roles, their order and the stops at each end.
// Each rule is a rule of ptv2_regras.md (IDs in the comments only; messages are plain text).
import type { RouteMember, RouteSource, Stop } from '@/core/data/route'
import { centreOf } from './geometry'
import { refKey } from './model'
import { ENTRY_ONLY_ROLES, EXIT_ONLY_ROLES, isServedRole, PLATFORM_ROLES, STOP_ROLES, TRACK_ROLES } from './ptv2'

/** Where a problem is on the map: a point, and the stop there when it is a stop. */
export interface IssueAt {
  lat: number
  lon: number
  stop?: Stop
}

export interface Issue {
  message: string
  at?: IssueAt
  /** The OSM object the message is about. */
  object?: { type: 'node' | 'way'; id: number }
  /** The tag that fixes the problem, in plain text, when there is one. */
  fix?: string
}

export interface StructureIssues {
  errors: Issue[]
  warnings: Issue[]
}

const isServed = (member: RouteMember) => isServedRole(member.role)

/** The track ways of the route: ways that are not stops or platforms. */
const isTrack = (member: RouteMember) => member.type === 'way' && member.publicTransport !== 'platform' && TRACK_ROLES.has(member.role) && !isServed(member)

/** The end of a way that does not touch `neighbour`. Null when it cannot be told. */
function freeEnd(way: number[], neighbour: number[] | undefined): 'start' | 'end' | null {
  if (way.length < 2 || !neighbour || neighbour.length < 2) return null
  const neighbourEnds = [neighbour[0], neighbour[neighbour.length - 1]]
  const startTouches = neighbourEnds.includes(way[0])
  const endTouches = neighbourEnds.includes(way[way.length - 1])
  if (startTouches === endTouches) return null
  return startTouches ? 'end' : 'start'
}

/** Where a member is drawn: a stop node, or the middle of a way's drawn line. Undefined when the route does not draw it. */
function memberPosition(route: RouteSource, member: RouteMember): IssueAt | undefined {
  if (member.type === 'node') {
    const stop = (route.stops ?? []).find((candidate) => candidate.key === refKey('node', member.ref))
    return stop ? { lat: stop.lat, lon: stop.lon, stop } : undefined
  }
  const index = route.ways?.indexOf(member.ref) ?? -1
  return index >= 0 ? centreOf(route.lines[index] ?? []) : undefined
}

/** The public_transport tag a role calls for, as plain text. Undefined for a role that calls for none. */
function expectedTag(role: string): string | undefined {
  if (STOP_ROLES.has(role)) return `public_transport=stop_position is expected for role ${role}`
  if (PLATFORM_ROLES.has(role)) return `public_transport=platform is expected for role ${role}`
  return undefined
}

/** The problems in the member list of a route. Routes saved without their members have none. */
export function checkStructure(route: RouteSource): StructureIssues {
  const errors: Issue[] = []
  const warnings: Issue[] = []
  const members = route.members
  if (!members) return { errors, warnings }

  const at = (member: RouteMember) => memberPosition(route, member)

  for (const member of members) {
    const object = { type: member.type, id: member.ref }
    const isStopPosition = member.publicTransport === 'stop_position'
    const isPlatform = member.publicTransport === 'platform'
    if (member.role === '' && (isStopPosition || isPlatform)) {
      errors.push({ message: 'Member has an empty or missing role.', at: at(member), object })
    } else if (member.role !== '' && isStopPosition && !STOP_ROLES.has(member.role)) {
      errors.push({ message: "Role does not match the object's public_transport.", at: at(member), object, fix: expectedTag(member.role) })
    } else if (member.role !== '' && isPlatform && !PLATFORM_ROLES.has(member.role)) {
      errors.push({ message: "Role does not match the object's public_transport.", at: at(member), object, fix: expectedTag(member.role) })
    }
    if (STOP_ROLES.has(member.role) && member.type === 'way') {
      errors.push({ message: 'stop_position must be a node.', at: at(member), object })
    }
  }

  const served = members.filter(isServed)
  const firstTrack = members.findIndex(isTrack)
  if (firstTrack !== -1 && members.slice(firstTrack + 1).some(isServed)) {
    errors.push({ message: 'Stop or platform comes after a way.' })
  }
  if (served.length < 2) {
    errors.push({ message: 'Route has no stop or platform, or only one.' })
  }
  if (served.length > 0 && (EXIT_ONLY_ROLES.has(served[0].role) || ENTRY_ONLY_ROLES.has(served[served.length - 1].role))) {
    const end = EXIT_ONLY_ROLES.has(served[0].role) ? served[0] : served[served.length - 1]
    errors.push({ message: 'First stop or platform is exit-only, or last is entry-only.', at: at(end) })
  }
  checkRouteEnds(route, members, warnings)
  return { errors, warnings }
}

/**
 * The first and last way of the route must hold the first and last stop, with the stop at the end of the way
 * the route starts or ends on. A way that runs on past the stop is a warning.
 */
function checkRouteEnds(route: RouteSource, members: RouteMember[], warnings: Issue[]) {
  const tracks = members.filter(isTrack).filter((member) => (member.nodes?.length ?? 0) > 1)
  const stops = members.filter((member) => STOP_ROLES.has(member.role) && member.type === 'node')
  if (tracks.length === 0 || stops.length === 0) return
  const check = (way: RouteMember, neighbour: RouteMember | undefined, stop: RouteMember, label: 'First' | 'Last') => {
    const nodes = way.nodes ?? []
    const index = nodes.indexOf(stop.ref)
    const what = label.toLowerCase()
    if (index === -1) {
      warnings.push({ message: `${label} way does not hold the ${what} stop.`, at: memberPosition(route, way), object: { type: 'way', id: way.ref } })
      return
    }
    // A single way has no neighbour: the stop only has to be at one of its ends.
    const free = neighbour ? freeEnd(nodes, neighbour.nodes) : null
    const atEnd = free === null ? index === 0 || index === nodes.length - 1 : index === (free === 'start' ? 0 : nodes.length - 1)
    if (!atEnd) warnings.push({ message: `${label} way runs past the ${what} stop.`, at: memberPosition(route, stop), object: { type: 'way', id: way.ref } })
  }
  check(tracks[0], tracks[1], stops[0], 'First')
  check(tracks[tracks.length - 1], tracks[tracks.length - 2], stops[stops.length - 1], 'Last')
}

/** True when the route has its member list, with the nodes of every way, so every rule could run. Older saved copies do not. */
export function membersChecked(route: RouteSource): boolean {
  return route.members !== undefined && route.members.every((member) => member.type !== 'way' || Array.isArray(member.nodes))
}
