import { describe, expect, it } from 'vitest'
import { unsharedRoutes } from '@/core/data/geojson'
import { type RouteSource } from '@/core/data/route'

function route(id: number, colour: string, ways: number[]): RouteSource {
  return {
    id,
    tags: { route: 'subway', ref: String(id), colour },
    lines: ways.map((_, at) => [
      [at, 0],
      [at + 1, 0],
    ]),
    ways,
  }
}

describe('unsharedRoutes', () => {
  it('keeps only the lines whose way no other line uses', () => {
    const [kept] = unsharedRoutes([route(1, '#ff0000', [7, 8]), route(2, '#00ff00', [7])])
    expect(kept.lines).toHaveLength(1)
    expect(kept.ways).toEqual([7, 8])
  })
})
