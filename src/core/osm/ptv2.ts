// The public transport (PTv2) meaning of OSM members and objects, in one place for the loader, the checks and the map.
import type { Tags } from './model'

/** Member roles of stop positions. */
export const STOP_ROLES: ReadonlySet<string> = new Set(['stop', 'stop_entry_only', 'stop_exit_only'])
/** Member roles of platforms, which are nodes or ways. */
export const PLATFORM_ROLES: ReadonlySet<string> = new Set(['platform', 'platform_entry_only', 'platform_exit_only'])
export const ENTRY_ONLY_ROLES: ReadonlySet<string> = new Set(['stop_entry_only', 'platform_entry_only'])
export const EXIT_ONLY_ROLES: ReadonlySet<string> = new Set(['stop_exit_only', 'platform_exit_only'])
/** Member roles of the track itself. */
export const TRACK_ROLES: ReadonlySet<string> = new Set(['', 'forward', 'backward'])

export const isStopRole = (role: string) => STOP_ROLES.has(role)
export const isPlatformRole = (role: string) => PLATFORM_ROLES.has(role)
/** A stop or a platform: a place where the route serves passengers. */
export const isServedRole = (role: string) => isStopRole(role) || isPlatformRole(role)

/** True for a way that is track. Platforms and areas drawn as ways are not. */
export function isTrackWay(tags: Tags): boolean {
  const { railway, public_transport: publicTransport, highway, area } = tags
  return railway !== 'platform' && publicTransport !== 'platform' && highway !== 'platform' && area !== 'yes'
}

/** The first tag of an object worth showing when nothing names what it is, as key=value. */
function leadTag(tags: Tags): string | undefined {
  for (const key of ['public_transport', 'railway', 'highway', 'amenity', 'building', 'barrier', 'entrance']) {
    if (tags[key]) return `${key}=${tags[key]}`
  }
  return undefined
}

/**
 * What a station area member is, from its tags, in words the editor shows. Anything without a known meaning shows
 * its main tag, so the member is never just "Other".
 */
export function memberKind(tags: Tags | undefined): string {
  if (!tags) return 'Unknown (not loaded)'
  if (tags.public_transport === 'stop_position' || tags.highway === 'bus_stop') return 'Stop position'
  if (tags.public_transport === 'platform' || tags.railway === 'platform' || tags.highway === 'platform') return 'Platform'
  if (tags.railway === 'subway_entrance' || tags.railway === 'train_station_entrance' || tags.entrance) return 'Entrance'
  if (tags.highway === 'elevator') return 'Elevator'
  if (tags.highway === 'steps') return 'Stairs'
  if (tags.highway === 'footway' || tags.highway === 'corridor' || tags.highway === 'pedestrian' || tags.highway === 'path') return 'Footway'
  if (tags.barrier) return 'Barrier'
  if (tags.railway === 'platform_edge') return 'Platform edge'
  if (tags.railway === 'station' || tags.public_transport === 'station') return 'Station'
  if (tags.amenity === 'ticket_validator' || tags.amenity === 'vending_machine' || tags.vending === 'public_transport_tickets') return 'Ticket machine'
  if (tags.building) return 'Building'
  const lead = leadTag(tags)
  return lead ? `Unclassified (${lead})` : 'Unclassified (no tags)'
}
