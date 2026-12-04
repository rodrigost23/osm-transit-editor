import type { RouteSource } from '@/core/data/route'
import { routeEnds } from '@/ui/format'

/** The route that runs the other way: its from is this one's to and vice versa. Null when none matches. */
export function reverseVariant(variants: RouteSource[], current: RouteSource): RouteSource | null {
  const ends = routeEnds(current)
  if (!ends) return null
  const [from, to] = ends
  return variants.find((variant) => {
    if (variant.id === current.id) return false
    const other = routeEnds(variant)
    return other !== null && other[0] === to && other[1] === from
  }) ?? null
}

/** Routes grouped by the pair of ends (from and to tags, or first and last stop), in the order they first appear. Group label "A ⇄ B". */
export function groupVariants(variants: RouteSource[]): { label: string; routes: RouteSource[] }[] {
  const groups = new Map<string, { label: string; routes: RouteSource[] }>()
  for (const route of variants) {
    const ends = routeEnds(route)
    // Both directions of a pair share one key; routes without two named stations share the unlabelled group.
    const key = ends ? [...ends].sort().join('\u0000') : ''
    const label = ends ? `${[...ends].sort().join(' ⇄ ')}` : ''
    const group = groups.get(key) ?? { label, routes: [] }
    group.routes.push(route)
    groups.set(key, group)
  }
  return [...groups.values()]
}
