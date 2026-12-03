// Checks the members of a route relation: their roles, their order and the stops at each end.
// Each rule is a rule of ptv2_regras.md, and its message starts with that rule's ID.
import type { RouteMember, RouteSource } from '@/core/data/geojson'
import type { TagIssues } from './tags'

const STOP_ROLES = new Set(['stop', 'stop_entry_only', 'stop_exit_only'])
const PLATFORM_ROLES = new Set(['platform', 'platform_entry_only', 'platform_exit_only'])
const ENTRY_ONLY_ROLES = new Set(['stop_entry_only', 'platform_entry_only'])
const EXIT_ONLY_ROLES = new Set(['stop_exit_only', 'platform_exit_only'])
const TRACK_ROLES = new Set(['', 'forward', 'backward'])

const isServed = (member: RouteMember) => STOP_ROLES.has(member.role) || PLATFORM_ROLES.has(member.role)

/** The track ways of the route: ways that are not stops or platforms. */
const isTrack = (member: RouteMember) => member.type === 'way' && member.publicTransport !== 'platform' && TRACK_ROLES.has(member.role) && !isServed(member)

/** The end of `way` that is free: the one that does not touch `neighbour`. Null when it cannot be told. */
function freeEnd(way: number[], neighbour: number[] | undefined): 'start' | 'end' | null {
  if (way.length < 2 || !neighbour || neighbour.length < 2) return null
  const neighbourEnds = [neighbour[0], neighbour[neighbour.length - 1]]
  const startTouches = neighbourEnds.includes(way[0])
  const endTouches = neighbourEnds.includes(way[way.length - 1])
  if (startTouches === endTouches) return null
  return startTouches ? 'end' : 'start'
}

/**
 * X-11: the first and last way of the route must hold the first and last stop, with the stop at the end of the way
 * the route starts or ends on. A way that runs on past the stop is reported as a warning.
 */
function checkRouteEnds(members: RouteMember[], warnings: string[]) {
  const tracks = members.filter(isTrack).filter((member) => (member.nodes?.length ?? 0) > 1)
  const stops = members.filter((member) => STOP_ROLES.has(member.role) && member.type === 'node')
  if (tracks.length === 0 || stops.length === 0) return
  const check = (way: RouteMember, neighbour: RouteMember | undefined, stop: RouteMember, label: 'First' | 'Last') => {
    const nodes = way.nodes ?? []
    const index = nodes.indexOf(stop.ref)
    const what = label.toLowerCase()
    if (index === -1) {
      warnings.push(`X-11: ${label} way does not hold the ${what} stop (way ${way.ref}).`)
      return
    }
    // A single way has no neighbour: the stop only has to be at one of its ends.
    const free = neighbour ? freeEnd(nodes, neighbour.nodes) : null
    const atEnd = free === null ? index === 0 || index === nodes.length - 1 : index === (free === 'start' ? 0 : nodes.length - 1)
    if (!atEnd) warnings.push(`X-11: ${label} way runs past the ${what} stop (way ${way.ref}).`)
  }
  check(tracks[0], tracks[1], stops[0], 'First')
  check(tracks[tracks.length - 1], tracks[tracks.length - 2], stops[stops.length - 1], 'Last')
}

/** The problems in the member list of a route. Routes saved without their members have none. */
export function checkStructure(route: RouteSource): TagIssues {
  const errors: string[] = []
  const warnings: string[] = []
  const members = route.members
  if (!members) return { errors, warnings }

  for (const member of members) {
    const kind = `${member.type} ${member.ref}`
    const isStopPosition = member.publicTransport === 'stop_position'
    const isPlatform = member.publicTransport === 'platform'
    if (member.role === '' && (isStopPosition || isPlatform)) {
      errors.push(`X-01: Member has an empty or missing role (${kind}).`)
    } else if (member.role !== '' && isStopPosition && !STOP_ROLES.has(member.role)) {
      errors.push(`X-02: Role does not match the object's public_transport (${kind}).`)
    } else if (member.role !== '' && isPlatform && !PLATFORM_ROLES.has(member.role)) {
      errors.push(`X-02: Role does not match the object's public_transport (${kind}).`)
    }
    if (STOP_ROLES.has(member.role) && member.type === 'way') {
      errors.push(`X-03: stop_position must be a node (${kind}).`)
    }
  }

  const served = members.filter(isServed)
  const firstTrack = members.findIndex(isTrack)
  if (firstTrack !== -1 && members.slice(firstTrack + 1).some(isServed)) {
    errors.push('X-06: Stop or platform comes after a way.')
  }
  if (served.length < 2) {
    errors.push('X-07: Route has no stop or platform, or only one.')
  }
  if (served.length > 0 && (EXIT_ONLY_ROLES.has(served[0].role) || ENTRY_ONLY_ROLES.has(served[served.length - 1].role))) {
    errors.push('X-10: First stop or platform is exit-only, or last is entry-only.')
  }
  checkRouteEnds(members, warnings)
  return { errors, warnings }
}
