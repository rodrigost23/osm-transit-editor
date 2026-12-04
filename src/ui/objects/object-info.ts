// What the object page shows for one OSM object: its kind, name and tags, the loaded routes that use it,
// and its place in the selected route when the page was opened from there.
import { refKey, parseRefKey, type OsmRef, type RefKey, type Tags } from '@/core/osm/model'
import type { RouteSource } from '@/core/data/route'
import { isPlatformRole } from '@/core/osm/ptv2'
import { displayStopName } from '@/ui/format'
import { itemKindOf, type MapItemKind } from '@/ui/map-icons/item-kind'
import { tagsOfKey, tagsOfStopArea } from '@/ui/panel/raw-tags'
import { presetOf, type ObjectPreset } from './presets'

export interface Usage {
  route: RouteSource
  role: string
  /** 1-based place of the object among the stops of the route, and how many stops the route has. Set when it is one of them. */
  position?: number
  total?: number
}

/** A stop_area that holds the object. */
export interface AreaRef {
  key: RefKey
  name: string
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
  /** The loaded stop areas that hold the object. */
  areas: AreaRef[]
  inRoute: InRoute | null
  /** Set for a stop_area: the objects it holds. Such a page shows its members instead of node fields. */
  members?: AreaMember[]
  /** For a stop_area with no platform member: whether the platform is missing in OSM, or only not loaded yet. */
  platformGap?: 'missing' | 'not-loaded'
}

export interface AreaMember {
  key: RefKey
  name: string
  kind: MapItemKind
  kindLabel: string
  role: string
  /** False when no loaded route lists the member: the page shows it greyed out as not used. */
  used: boolean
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
  const area = stopAreaInfo(key, known)
  if (area) return area
  const tags = (context ? tagsOfKey(context, key) : null) ?? known.map((route) => tagsOfKey(route, key)).find((found) => found !== null) ?? null
  const preset = tags ? presetOf(tags) : null
  // The route it was opened from first, then any loaded route: an object opened from the map has no route.
  const sources = context ? [context, ...known] : known
  const member = sources.flatMap((route) => route.stopAreas ?? []).flatMap((area) => area.members).find((candidate) => candidate.key === key)
  const stop = sources.flatMap((route) => route.stops ?? []).find((candidate) => candidate.key === key)
  const platform = sources.flatMap((route) => route.platforms ?? []).find((candidate) => candidate.key === key)
  const kind: MapItemKind = preset?.kind ?? (platform ? 'platform' : stop ? 'stop' : member ? itemKindOf(member.kind) : 'other')
  const name = tags?.name || (stop?.name && displayStopName(stop.name)) || platform?.name || member?.name || KIND_LABEL[kind]

  const usedBy = known.flatMap((route) => {
    const role = roleIn(route, key)
    if (role === undefined) return []
    const stops = route.stops ?? []
    const at = stops.findIndex((candidate) => candidate.key === key)
    return [{ route, role, position: at >= 0 ? at + 1 : undefined, total: at >= 0 ? stops.length : undefined }]
  })
  const areas = [...new Map(known.flatMap((route) => route.stopAreas ?? []).filter((area) => area.members.some((candidate) => candidate.key === key)).map((area) => [area.id, { key: `r${area.id}`, name: area.name || KIND_LABEL.area }])).values()]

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

  return { key, ref: parseRefKey(key), kind, kindLabel: KIND_LABEL[kind], name, tags, preset, usedBy, areas, inRoute }
}

/** The page data of a stop_area, or undefined when the key is not a loaded stop_area. Its tags are shown only when they were loaded. */
function stopAreaInfo(key: RefKey, known: readonly RouteSource[]): ObjectInfo | undefined {
  const ref = parseRefKey(key)
  if (ref?.type !== 'relation') return undefined
  for (const route of known) {
    const area = route.stopAreas?.find((candidate) => candidate.id === ref.id)
    if (!area) continue
    const members = area.members.map((member) => {
      const kind = itemKindOf(member.kind)
      // The station itself and its entrances are never members of a route, so they are not "not used".
      const used = kind === 'entrance' || member.kind === 'Station' || known.some((candidate) => roleIn(candidate, member.key) !== undefined)
      return { key: member.key, name: member.name || KIND_LABEL[kind], kind, kindLabel: KIND_LABEL[kind], role: member.role, used }
    })
    const servers = known.filter((candidate) => area.members.some((member) => roleIn(candidate, member.key) !== undefined))
    // A route that lists more platform members than were loaded may only be missing them from the data at hand.
    const unloaded = servers.some((candidate) => (candidate.members ?? []).filter((member) => isPlatformRole(member.role)).length > (candidate.platforms ?? []).length)
    const hasPlatform = members.some((member) => member.kind === 'platform')
    const platformGap = hasPlatform || servers.length === 0 ? undefined : unloaded ? 'not-loaded' : 'missing'
    return { key, ref, kind: 'area', kindLabel: KIND_LABEL.area, name: area.name || KIND_LABEL.area, tags: tagsOfStopArea(route, area.id), preset: null, usedBy: [], areas: [], inRoute: null, members, platformGap }
  }
  return undefined
}
