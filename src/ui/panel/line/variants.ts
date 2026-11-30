import type { RouteSource, Stop } from '@/core/data/geojson'
import { displayStopName } from '@/ui/format'

/** The first and last named stations of a route, or null when it has fewer than two. */
function endpoints(route: RouteSource): [string, string] | null {
  const named: Stop[] = (route.stops ?? []).filter((stop) => stop.name)
  if (named.length < 2) return null
  return [displayStopName(named[0].name), displayStopName(named[named.length - 1].name)]
}

/** The route that runs the other way: its first stop is this one's last and vice versa. Null when none matches. */
export function reverseVariant(variants: RouteSource[], current: RouteSource): RouteSource | null {
  const ends = endpoints(current)
  if (!ends) return null
  const [from, to] = ends
  return variants.find((variant) => {
    if (variant.id === current.id) return false
    const other = endpoints(variant)
    return other !== null && other[0] === to && other[1] === from
  }) ?? null
}

/** Routes grouped by the pair of end stations, in the order they first appear. Group label "A ⇄ B". */
export function groupVariants(variants: RouteSource[]): { label: string; routes: RouteSource[] }[] {
  const groups = new Map<string, { label: string; routes: RouteSource[] }>()
  for (const route of variants) {
    const ends = endpoints(route)
    // Both directions of a pair share one key; routes without two named stations share the unlabelled group.
    const key = ends ? [...ends].sort().join('\u0000') : ''
    const label = ends ? `${[...ends].sort().join(' ⇄ ')}` : ''
    const group = groups.get(key) ?? { label, routes: [] }
    group.routes.push(route)
    groups.set(key, group)
  }
  return [...groups.values()]
}
