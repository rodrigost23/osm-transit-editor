// What the object page shows for one OSM object: its kind, name and tags, the loaded routes that use it,
// and its place in the selected route when the page was opened from there.
import { refKey, parseRefKey, type OsmRef, type RefKey, type Tags } from '@/core/osm/model'
import type { RouteSource } from '@/core/data/route'
import { displayStopName } from '@/ui/format'
import { itemKindOf, type MapItemKind } from '@/ui/map-icons/item-kind'
import { tagsOfKey } from '@/ui/panel/raw-tags'
import { presetOf, type ObjectPreset } from './presets'

export interface Usage {
  route: RouteSource
  role: string
}

export interface InRoute {
  role: string
  /** 1-based place of the stop in the route, when the object is one of its stops. */
  position?: number
  total?: number
  previous?: string
  next?: string
}

export interface ObjectInfo {
  key: RefKey
  ref: OsmRef | undefined
  kind: MapItemKind
  kindLabel: string
  name: string
  tags: Tags | null
  preset: ObjectPreset | null
  usedBy: Usage[]
  inRoute: InRoute | null
}

const KIND_LABEL: Record<MapItemKind, string> = {
  stop: 'Stop position',
  platform: 'Platform',
  entrance: 'Entrance',
  stairs: 'Stairs',
  elevator: 'Elevator',
  area: 'Stop area',
  other: 'Object',
}

/** The role an object has in a route, or undefined when the route does not list it. */
export function roleIn(route: RouteSource, key: RefKey): string | undefined {
  const member = route.members?.find((candidate) => refKey(candidate.type, candidate.ref) === key)
  if (member) return member.role
  const stop = route.stops?.find((candidate) => candidate.key === key)
  if (stop) return stop.role ?? 'stop'
  if (route.platforms?.some((platform) => platform.key === key)) return 'platform'
  return undefined
}

/** Builds the page data for one object. `context` is the selected route the page was opened from, if any. */
export function objectInfo(key: RefKey, known: readonly RouteSource[], context: RouteSource | null): ObjectInfo {
  const tags = (context ? tagsOfKey(context, key) : null) ?? known.map((route) => tagsOfKey(route, key)).find((found) => found !== null) ?? null
  const preset = tags ? presetOf(tags) : null
  const member = context?.stopAreas?.flatMap((area) => area.members).find((candidate) => candidate.key === key)
  const stop = context?.stops?.find((candidate) => candidate.key === key)
  const platform = context?.platforms?.find((candidate) => candidate.key === key)
  const kind: MapItemKind = preset?.kind ?? (platform ? 'platform' : stop ? 'stop' : member ? itemKindOf(member.kind) : 'other')
  const name = tags?.name || (stop?.name && displayStopName(stop.name)) || platform?.name || member?.name || KIND_LABEL[kind]

  const usedBy = known.flatMap((route) => {
    const role = roleIn(route, key)
    return role === undefined ? [] : [{ route, role }]
  })

  let inRoute: InRoute | null = null
  const role = context ? roleIn(context, key) : undefined
  if (context && role !== undefined) {
    const stops = context.stops ?? []
    const at = stops.findIndex((candidate) => candidate.key === key)
    inRoute = {
      role,
      position: at >= 0 ? at + 1 : undefined,
      total: at >= 0 ? stops.length : undefined,
      previous: at > 0 ? displayStopName(stops[at - 1].name) : undefined,
      next: at >= 0 && at < stops.length - 1 ? displayStopName(stops[at + 1].name) : undefined,
    }
  }

  return { key, ref: parseRefKey(key), kind, kindLabel: KIND_LABEL[kind], name, tags, preset, usedBy, inRoute }
}
