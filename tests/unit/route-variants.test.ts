import { describe, expect, it } from 'vitest'
import type { RouteSource } from '@/core/data/geojson'
import { groupVariants, reverseVariant } from '@/ui/panel/line/variants'

function route(id: number, from?: string, to?: string): RouteSource {
  const names = [from, to].filter((name): name is string => Boolean(name))
  const stops = names.length === 2 ? names.map((name, index) => ({ key: `n${id}${index}`, name, lat: 0, lon: 0 })) : undefined
  return { id, tags: {}, lines: [], stops }
}

describe('reverseVariant', () => {
  it('pairs the two directions of a line', () => {
    const forward = route(1, 'Praia Formosa', 'Praça XV')
    const back = route(2, 'Praça XV', 'Praia Formosa')
    expect(reverseVariant([forward, back], forward)?.id).toBe(2)
    expect(reverseVariant([forward, back], back)?.id).toBe(1)
  })

  it('returns null when no route runs the other way', () => {
    const only = route(1, 'Praia Formosa', 'Praça XV')
    expect(reverseVariant([only, route(2, 'Carioca', 'Santos Dumont')], only)).toBeNull()
  })

  it('returns null when the stops are not loaded', () => {
    const bare = route(1)
    expect(reverseVariant([bare, route(2)], bare)).toBeNull()
  })
})

describe('groupVariants', () => {
  it('groups 8 routes into 4 pairs', () => {
    const pairs: [string, string][] = [
      ['A', 'B'],
      ['C', 'D'],
      ['E', 'F'],
      ['G', 'H'],
    ]
    const routes = pairs.flatMap(([from, to], index) => [route(index * 2 + 1, from, to), route(index * 2 + 2, to, from)])
    const groups = groupVariants(routes)
    expect(groups).toHaveLength(4)
    expect(groups.every((group) => group.routes.length === 2)).toBe(true)
    expect(groups[0].label).toBe('A ⇄ B')
  })

  it('puts every route without stops into one unlabelled group', () => {
    const groups = groupVariants([route(1), route(2)])
    expect(groups).toHaveLength(1)
    expect(groups[0].label).toBe('')
    expect(groups[0].routes).toHaveLength(2)
  })
})
