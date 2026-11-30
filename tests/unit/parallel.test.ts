import { describe, expect, it } from 'vitest'
import { linesToGeoJSON, type RouteSource } from '@/core/data/geojson'
import { laneOffset, LANE_SPACING, sharedTrackColours, toPixels, type Run } from '@/core/data/parallel'

const ZOOM = 12
// One degree of longitude at the equator, in pixels at ZOOM, and a 3-pixel gap in degrees.
const PIXEL = 360 / (512 * 2 ** ZOOM)

function run(line: string, colour: string, coordinates: [number, number][]): Run {
  return { line, colour, coordinates }
}

describe('sharedTrackColours', () => {
  it('merges runs of two lines that lie on the same track, each getting both colours', () => {
    const result = sharedTrackColours(
      [run('a', '#f00', [[0, 0], [1, 0]]), run('b', '#0f0', [[0, 0], [1, 0]])],
      ZOOM,
    )
    expect(result).toEqual([['#f00', '#0f0'], ['#f00', '#0f0']])
  })

  it('keeps a run alone when another line is far away or crosses it', () => {
    const far = sharedTrackColours([run('a', '#f00', [[0, 0], [1, 0]]), run('b', '#0f0', [[0, 10 * PIXEL * 100], [1, 10 * PIXEL * 100]])], ZOOM)
    expect(far).toEqual([['#f00'], ['#0f0']])
    const crossing = sharedTrackColours([run('a', '#f00', [[0, 0], [1, 0]]), run('b', '#0f0', [[0.5, -1], [0.5, 1]])], ZOOM)
    expect(crossing).toEqual([['#f00'], ['#0f0']])
  })

  it('never merges runs of the same line, and counts a colour once', () => {
    const result = sharedTrackColours([run('a', '#f00', [[0, 0], [1, 0]]), run('a', '#f00', [[0, 0], [1, 0]]), run('b', '#f00', [[0, 0], [1, 0]])], ZOOM)
    expect(result).toEqual([['#f00'], ['#f00'], ['#f00']])
  })

  it('ignores zero-length segments', () => {
    expect(sharedTrackColours([run('a', '#f00', [[0, 0], [0, 0]])], ZOOM)).toEqual([['#f00']])
  })

  it('projects latitudes beyond the Mercator limit to the edge of the world', () => {
    const [, y] = toPixels([0, 89], 0)
    expect(Number.isFinite(y)).toBe(true)
  })
})

describe('linesToGeoJSON lanes', () => {
  const tags = (ref: string, colour: string) => ({ ref, network: 'N', operator: 'O', colour })

  it('puts two lines on one way in two lanes, LANE_SPACING pixels apart, centred on the track', () => {
    const red: RouteSource = { id: 1, tags: tags('R', '#ff0000'), lines: [[[0, 0], [1, 0]]], ways: [100] }
    const green: RouteSource = { id: 2, tags: tags('G', '#00ff00'), lines: [[[0, 0], [1, 0]]], ways: [100] }
    const [a, b] = linesToGeoJSON([red, green], ZOOM).features.map((feature) => feature.properties)
    expect(a.offset).toBe(-LANE_SPACING / 2)
    expect(b.offset).toBe(LANE_SPACING / 2)
  })

  it('keeps a line alone on its track at offset 0, at any zoom', () => {
    const red: RouteSource = { id: 1, tags: tags('R', '#ff0000'), lines: [[[0, 0], [1, 0]]], ways: [100] }
    const green: RouteSource = { id: 2, tags: tags('G', '#00ff00'), lines: [[[0, 0], [1, 0]]], ways: [100] }
    expect(linesToGeoJSON([red], ZOOM).features[0].properties.offset).toBe(0)
    expect(linesToGeoJSON([red, green], 14).features.map((feature) => feature.properties.offset)).toEqual([-4, 4])
  })
})

describe('laneOffset', () => {
  it('centres the lanes of a track on the track, LANE_SPACING pixels apart', () => {
    expect(laneOffset(0, 1)).toBe(0)
    expect(laneOffset(0, 2)).toBe(-LANE_SPACING / 2)
    expect(laneOffset(1, 2)).toBe(LANE_SPACING / 2)
    expect(laneOffset(0, 3)).toBe(-LANE_SPACING)
    expect(laneOffset(2, 3)).toBe(LANE_SPACING)
  })
})
