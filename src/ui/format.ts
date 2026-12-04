import type { RouteSource, Stop } from '@/core/data/route'
import { lineName } from '@/core/data/lines'

/** The line's name without a trailing "(from → to)" part, which the direction labels show instead. */
export function displayLineName(route: RouteSource): string {
  return lineName(route).replace(/\s*\([^)]*\)\s*$/, '')
}

/** A station name without the " - Sentido ..." suffix that some OSM stop names carry. */
export function displayStopName(name: string): string {
  return name.replace(/\s+-\s+Sentido\b.*$/i, '')
}

/** Which rule gave a route its label. */
export type LabelRule = 'name' | 'ends' | 'via' | 'id'

export interface RouteLabel {
  text: string
  rule: LabelRule
  /** One sentence on why this label was used, for a tooltip. */
  why: string
}

/** The from and to of a route: its tags, or the names of its first and last stops when a tag is missing. */
export function routeEnds(route: RouteSource): [string, string] | null {
  const named = (route.stops ?? []).filter((stop: Stop) => stop.name)
  const from = route.tags.from?.trim() || (named.length >= 2 ? displayStopName(named[0].name) : '')
  const to = route.tags.to?.trim() || (named.length >= 2 ? displayStopName(named[named.length - 1].name) : '')
  return from && to ? [from, to] : null
}

function endsText(route: RouteSource): string {
  const ends = routeEnds(route)
  return ends ? `${ends[0]} → ${ends[1]}` : ''
}

function viaText(route: RouteSource): string {
  return route.tags.via?.trim() ?? ''
}

/** True when no other route of the line gives the same text. */
function unique(route: RouteSource, siblings: RouteSource[], text: (route: RouteSource) => string): boolean {
  return siblings.every((other) => other.id === route.id || text(other) !== text(route))
}

/**
 * The label of a route among the routes of its line: its name, or when another route has the same
 * name, from → to, or when those match too, via, and the relation id when nothing tells them apart.
 */
export function routeLabel(route: RouteSource, siblings: RouteSource[] = [route]): RouteLabel {
  const name = route.tags.name?.trim() ?? ''
  if (name && unique(route, siblings, (r) => r.tags.name?.trim() ?? '')) {
    return { text: name, rule: 'name', why: 'The route name.' }
  }
  const ends = endsText(route)
  if (ends && unique(route, siblings, endsText)) {
    return { text: ends, rule: 'ends', why: name ? 'Another route has the same name, so this shows where it starts and ends.' : 'The route has no name, so this shows where it starts and ends.' }
  }
  const via = viaText(route)
  if (via && unique(route, siblings, (r) => `${endsText(r)}|${viaText(r)}`)) {
    return { text: ends ? `${ends} via ${via}` : `via ${via}`, rule: 'via', why: 'Another route has the same name and ends, so this adds the via tag.' }
  }
  return { text: `Route ${route.id}`, rule: 'id', why: 'Nothing tells this route apart from another one, so it shows its relation id.' }
}

/** The label text of a route among its line's routes. */
export function directionLabel(route: RouteSource, siblings?: RouteSource[]): string {
  return routeLabel(route, siblings).text
}
