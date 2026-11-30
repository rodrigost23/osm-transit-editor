import { describe, expect, it } from 'vitest'
import { sharedWaysToGeoJSON, unsharedRoutes, type RouteSource } from '@/core/data/geojson'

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

describe('sharedWaysToGeoJSON', () => {
  it('stripes a way used by two lines with both colours, in route order', () => {
    const collection = sharedWaysToGeoJSON([route(2, '#00ff00', [7]), route(1, '#ff0000', [7, 8])])
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties.colours).toEqual(['#ff0000', '#00ff00'])
    expect(collection.features[0].properties.image).toBe('stripe-#ff0000-#00ff00')
  })

  it('leaves out ways used by one line, and by routes of the same colour', () => {
    expect(sharedWaysToGeoJSON([route(1, '#ff0000', [7, 8]), route(2, '#ff0000', [7])]).features).toEqual([])
  })
})

describe('unsharedRoutes', () => {
  it('keeps only the lines whose way no other line uses', () => {
    const [kept] = unsharedRoutes([route(1, '#ff0000', [7, 8]), route(2, '#00ff00', [7])])
    expect(kept.lines).toHaveLength(1)
    expect(kept.ways).toEqual([7, 8])
  })
})
