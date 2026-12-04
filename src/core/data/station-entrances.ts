import type { LonLat } from '@/core/osm/geometry'
import { metresBetween } from '@/core/osm/geometry'
import type { StopAreaMember } from './route'

/** How an entrance may be used, from the member role. */
export type EntranceUse = 'entry' | 'exit' | 'both'

export function entranceUse(role: string | undefined): EntranceUse {
  if (role?.endsWith('entry_only')) return 'entry'
  if (role?.endsWith('exit_only')) return 'exit'
  return 'both'
}

/** One entrance of a station area, with what tells it apart from the others of the same name. */
export interface EntranceInfo {
  key: string
  name: string
  /** The ref tag, or empty when the entrance has none. */
  ref: string
  use: EntranceUse
  role: string
  /** Metres from the stop, or undefined when the entrance has no position. */
  metres?: number
  /** Compass direction from the stop, such as NE. */
  direction?: string
  /** Tags worth showing next to the entrance, as key=value. */
  notes: string[]
}

/** The entrances that share one name. */
export interface EntranceGroup {
  name: string
  entrances: EntranceInfo[]
  entry: number
  exit: number
  both: number
  withoutRef: number
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

/** The compass direction (N, NE, ...) of `to` as seen from `from`. */
export function compassDirection(from: LonLat, to: LonLat): string {
  const lat = (from[1] * Math.PI) / 180
  const dx = (to[0] - from[0]) * Math.cos(lat)
  const dy = to[1] - from[1]
  const degrees = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
  return COMPASS[Math.round(degrees / 45) % 8]
}

const NOTE_KEYS = ['wheelchair', 'level', 'layer', 'opening_hours']

/** The entrances among the members of a station area, with their use, distance and direction from the stop. */
export function entranceInfos(members: readonly StopAreaMember[], stop: LonLat, tagsOf: (key: string) => Record<string, string> | null): EntranceInfo[] {
  return members
    .filter((member) => member.kind === 'Entrance')
    .map((member): EntranceInfo => {
      const tags = tagsOf(member.key) ?? {}
      const at: LonLat | undefined = member.lat !== undefined && member.lon !== undefined ? [member.lon, member.lat] : undefined
      return {
        key: member.key,
        name: member.name ?? '',
        ref: tags.ref ?? '',
        use: entranceUse(member.role),
        role: member.role,
        metres: at ? Math.round(metresBetween(stop, at)) : undefined,
        direction: at ? compassDirection(stop, at) : undefined,
        notes: NOTE_KEYS.filter((key) => tags[key]).map((key) => `${key}=${tags[key]}`),
      }
    })
}

/** Groups entrances by name, nearest first inside each group. Groups keep the order their first entrance came in. */
export function groupEntrances(entrances: readonly EntranceInfo[]): EntranceGroup[] {
  const groups = new Map<string, EntranceGroup>()
  for (const entrance of entrances) {
    const group = groups.get(entrance.name) ?? { name: entrance.name, entrances: [], entry: 0, exit: 0, both: 0, withoutRef: 0 }
    group.entrances.push(entrance)
    group[entrance.use] += 1
    if (!entrance.ref) group.withoutRef += 1
    groups.set(entrance.name, group)
  }
  for (const group of groups.values()) group.entrances.sort((a, b) => (a.metres ?? Infinity) - (b.metres ?? Infinity))
  return [...groups.values()]
}
