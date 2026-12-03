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

/** The problems in the member list of a route, as errors. Routes saved without their members have none. */
export function checkStructure(route: RouteSource): TagIssues {
  const errors: string[] = []
  const members = route.members
  if (!members) return { errors, warnings: [] }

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
  return { errors, warnings: [] }
}
