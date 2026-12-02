import { describe, expect, it } from 'vitest'
import { arrowRoutes, arrowsToGeoJSON, routePaths, unselectedArrowRoutes } from '@/core/data/arrows'
import type { RouteSource } from '@/core/data/geojson'

function route(id: number, ways: number[], lines: [number, number][][]): RouteSource {
  return { id, tags: { route: 'subway', colour: '#ff0000' }, lines, ways }
}

describe('routePaths', () => {
  it('turns ways stored backwards so the path follows the route order', () => {
    const first: [number, number][] = [
      [0, 0],
      [1, 0],
    ]
    // The second way is stored from its far end, so it must be reversed to continue the first.
    const second: [number, number][] = [
      [2, 0],
      [1, 0],
    ]
    const result = routePaths(route(1, [10, 11], [first, second]))
    expect(result).toEqual([
      [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
    ])
  })

  it('starts a new path after a gap between ways', () => {
    const result = routePaths(
      route(1, [10, 11], [
        [
          [0, 0],
          [1, 0],
        ],
        [
          [5, 0],
          [6, 0],
        ],
      ]),
    )
    expect(result).toHaveLength(2)
  })
})

describe('arrowRoutes', () => {
  const outbound = route(1, [10, 11], [])
  const sameTrack = route(2, [11, 10], [])
  const otherPath = route(3, [20, 21], [])

  it('draws nothing when no route of the line is selected', () => {
    expect(arrowRoutes([outbound, otherPath], null)).toEqual([])
  })

  it('keeps only the ways no other route of the line uses, when nothing is selected', () => {
    const a = route(1, [10, 11], [[[0, 0], [1, 0]], [[1, 0], [2, 0]]])
    const b = route(2, [11, 12], [[[1, 0], [2, 0]], [[2, 0], [3, 0]]])
    expect(unselectedArrowRoutes([a, b]).map((r) => r.ways)).toEqual([[10], [12]])
    expect(unselectedArrowRoutes([a])).toEqual([])
  })

  it('draws the selected route first, and skips routes on the same ways', () => {
    expect(arrowRoutes([outbound, sameTrack, otherPath], 1).map((r) => r.id)).toEqual([1, 3])
  })
})

describe('arrowsToGeoJSON', () => {
  it('gives each path the colour of its route', () => {
    const collection = arrowsToGeoJSON([
      route(1, [10], [
        [
          [0, 0],
          [1, 0],
        ],
      ]),
    ])
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties.colour).toBe('#ff0000')
  })
})
