// Checks the members of a route relation: their roles, their order and the stops at each end.
// Each rule is a rule of ptv2_regras.md (IDs in the comments only; messages are plain text).
import type { RouteMember, RouteSource, Stop } from '@/core/data/geojson'

/** Where a problem is on the map: a point, and the stop there when it is a stop. */
export interface IssueAt {
  lat: number
  lon: number
  stop?: Stop
}

export interface Issue {
  message: string
  at?: IssueAt
}

export interface StructureIssues {
  errors: Issue[]
  warnings: Issue[]
}

const STOP_ROLES = new Set(['stop', 'stop_entry_only', 'stop_exit_only'])
const PLATFORM_ROLES = new Set(['platform', 'platform_entry_only', 'platform_exit_only'])
const ENTRY_ONLY_ROLES = new Set(['stop_entry_only', 'platform_entry_only'])
const EXIT_ONLY_ROLES = new Set(['stop_exit_only', 'platform_exit_only'])
const TRACK_ROLES = new Set(['', 'forward', 'backward'])

const isServed = (member: RouteMember) => STOP_ROLES.has(member.role) || PLATFORM_ROLES.has(member.role)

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

/** The problems in the member list of a route. Routes saved without their members have none. */
export function checkStructure(route: RouteSource): StructureIssues {
  const errors: Issue[] = []
  const warnings: Issue[] = []
  const members = route.members
  if (!members) return { errors, warnings }

  // The stop of a node member, when the route lists it with a position.
  const stopAt = (member: RouteMember): IssueAt | undefined => {
    const stop = member.type === 'node' ? (route.stops ?? []).find((candidate) => candidate.key === `n${member.ref}`) : undefined
    return stop ? { lat: stop.lat, lon: stop.lon, stop } : undefined
  }
  // The middle of a way's drawn line, when the route draws it.
  const wayAt = (member: RouteMember): IssueAt | undefined => {
    const index = route.ways?.indexOf(member.ref) ?? -1
    const line = index >= 0 ? route.lines[index] : undefined
    if (!line || line.length === 0) return undefined
    return {
      lon: line.reduce((sum, point) => sum + point[0], 0) / line.length,
      lat: line.reduce((sum, point) => sum + point[1], 0) / line.length,
    }
  }
  const at = (member: RouteMember) => (member.type === 'node' ? stopAt(member) : wayAt(member))

  for (const member of members) {
    const kind = `${member.type} ${member.ref}`
    const isStopPosition = member.publicTransport === 'stop_position'
    const isPlatform = member.publicTransport === 'platform'
    if (member.role === '' && (isStopPosition || isPlatform)) {
      errors.push({ message: `Member has an empty or missing role (${kind}).`, at: at(member) })
    } else if (member.role !== '' && isStopPosition && !STOP_ROLES.has(member.role)) {
      errors.push({ message: `Role does not match the object's public_transport (${kind}).`, at: at(member) })
    } else if (member.role !== '' && isPlatform && !PLATFORM_ROLES.has(member.role)) {
      errors.push({ message: `Role does not match the object's public_transport (${kind}).`, at: at(member) })
    }
    if (STOP_ROLES.has(member.role) && member.type === 'way') {
      errors.push({ message: `stop_position must be a node (${kind}).`, at: at(member) })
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
  const stopOf = (member: RouteMember): IssueAt | undefined => {
    const stop = (route.stops ?? []).find((candidate) => candidate.key === `n${member.ref}`)
    return stop ? { lat: stop.lat, lon: stop.lon, stop } : undefined
  }
  const wayOf = (member: RouteMember): IssueAt | undefined => {
    const index = route.ways?.indexOf(member.ref) ?? -1
    const line = index >= 0 ? route.lines[index] : undefined
    if (!line || line.length === 0) return undefined
    return {
      lon: line.reduce((sum, point) => sum + point[0], 0) / line.length,
      lat: line.reduce((sum, point) => sum + point[1], 0) / line.length,
    }
  }
  const check = (way: RouteMember, neighbour: RouteMember | undefined, stop: RouteMember, label: 'First' | 'Last') => {
    const nodes = way.nodes ?? []
    const index = nodes.indexOf(stop.ref)
    const what = label.toLowerCase()
    if (index === -1) {
      warnings.push({ message: `${label} way does not hold the ${what} stop (way ${way.ref}).`, at: wayOf(way) })
      return
    }
    // A single way has no neighbour: the stop only has to be at one of its ends.
    const free = neighbour ? freeEnd(nodes, neighbour.nodes) : null
    const atEnd = free === null ? index === 0 || index === nodes.length - 1 : index === (free === 'start' ? 0 : nodes.length - 1)
    if (!atEnd) warnings.push({ message: `${label} way runs past the ${what} stop (way ${way.ref}).`, at: stopOf(stop) })
  }
  check(tracks[0], tracks[1], stops[0], 'First')
  check(tracks[tracks.length - 1], tracks[tracks.length - 2], stops[stops.length - 1], 'Last')
}

/** True when the route has its member list, with the nodes of every way, so every rule could run. Older saved copies do not. */
export function membersChecked(route: RouteSource): boolean {
  return route.members !== undefined && route.members.every((member) => member.type !== 'way' || Array.isArray(member.nodes))
}
