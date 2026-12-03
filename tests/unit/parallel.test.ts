import { describe, expect, it } from 'vitest'
import { LANE_SPACING, SAMPLE_STEP, laneOffset, laneProfiles, toPixels, type Run } from '@/core/data/parallel'

const ZOOM = 12
// One pixel at the equator, in degrees, at ZOOM.
const PIXEL = 360 / (512 * 2 ** ZOOM)
const HALF = LANE_SPACING / 2

function run(line: string, coordinates: [number, number][]): Run {
  return { line, colour: '#000000', coordinates }
}

describe('laneProfiles', () => {
  it('puts two lines on one track in two lanes, in the order of their names', () => {
    const [a, b] = laneProfiles([run('a', [[0, 0], [1, 0]]), run('b', [[0, 0], [1, 0]])], ZOOM)
    expect(new Set(a)).toEqual(new Set([-HALF]))
    expect(new Set(b)).toEqual(new Set([HALF]))
  })

  it('keeps a run alone when another line is far away or crosses it', () => {
    const far = laneProfiles([run('a', [[0, 0], [1, 0]]), run('b', [[0, 100 * PIXEL], [1, 100 * PIXEL]])], ZOOM)
    expect(far.flat().every((offset) => offset === 0)).toBe(true)
    const [crossed] = laneProfiles([run('a', [[0, 0], [1, 0]]), run('b', [[0.5, -1], [0.5, 1]])], ZOOM)
    // Only the few samples at the crossing could be near the other line, and it points another way.
    expect(crossed.every((offset) => offset === 0)).toBe(true)
  })

  it('never merges runs of the same line', () => {
    const profiles = laneProfiles([run('a', [[0, 0], [1, 0]]), run('a', [[0, 0], [1, 0]])], ZOOM)
    expect(profiles.flat().every((offset) => offset === 0)).toBe(true)
  })

  it('shares lanes only along the part where runs lie together', () => {
    const [long, short] = laneProfiles([run('a', [[0, 0], [2, 0]]), run('b', [[1, 0], [2, 0]])], ZOOM)
    expect(long[0]).toBe(0)
    expect(long[long.length - 1]).toBe(-HALF)
    expect(short.every((offset) => offset === HALF)).toBe(true)
    // The sample spacing is about SAMPLE_STEP pixels.
    const total = toPixels([2, 0], ZOOM)[0] - toPixels([0, 0], ZOOM)[0]
    expect(long.length).toBe(Math.ceil(total / SAMPLE_STEP) + 1)
  })

  it('moves a chain of tracks a few pixels apart onto lanes, when only the neighbours are close', () => {
    // Tracks 2 px apart, from south (a) to north (c): each is moved so the three end up one lane apart.
    const profiles = laneProfiles(
      [run('a', [[0, 0], [1, 0]]), run('b', [[0, 2 * PIXEL], [1, 2 * PIXEL]]), run('c', [[0, 4 * PIXEL], [1, 4 * PIXEL]])],
      ZOOM,
    )
    profiles.map((profile) => profile[10]).forEach((offset, at) => expect(offset).toBeCloseTo([1, 0, -1][at], 6))
  })

  it('pulls tracks that are further apart only part of the way, up to none at MERGE_DISTANCE', () => {
    const near = laneProfiles([run('a', [[0, 0], [1, 0]]), run('b', [[0, 5 * PIXEL], [1, 5 * PIXEL]])], ZOOM)
    // 5 px apart, each 2.5 px from the centre and 1.5 px from its lane: pulled 3/4 of the 1 px between them.
    expect(near[0][10]).toBeCloseTo(-0.75, 1)
    const edge = laneProfiles([run('a', [[0, 0], [1, 0]]), run('b', [[0, 8 * PIXEL], [1, 8 * PIXEL]])], ZOOM)
    expect(edge.flat().every((offset) => Math.abs(offset) < 0.05)).toBe(true)
  })

  it('takes opposite directions along one track as one track', () => {
    const [a, b] = laneProfiles([run('a', [[0, 0], [1, 0]]), run('b', [[1, 0], [0, 0]])], ZOOM)
    // Offsets are to the right of each run's own direction, so equal values are opposite sides of the track.
    expect(a[10]).toBe(-HALF)
    expect(b[10]).toBe(-HALF)
  })

  it('puts a line that leaves to the north in the north lane, whatever the names', () => {
    const [stays, leaves] = laneProfiles(
      [run('a', [[0, 0], [2, 0]]), run('b', [[0, 0], [1, 0]]), run('b', [[1, 0], [1.5, 0.3]])],
      ZOOM,
    ).slice(0, 3).map((profile) => profile[2])
    expect(leaves).toBeLessThan(stays)
  })

  it('gives a run with no length two samples and no lane', () => {
    expect(laneProfiles([run('a', [[0, 0], [0, 0]])], ZOOM)).toEqual([[0, 0]])
  })
})

describe('toPixels', () => {
  it('projects latitudes beyond the Mercator limit to the edge of the world', () => {
    const [, y] = toPixels([0, 89], 0)
    expect(Number.isFinite(y)).toBe(true)
  })
})

describe('laneOffset', () => {
  it('centres the lanes of a track on the track, LANE_SPACING pixels apart', () => {
    expect(laneOffset(0, 1)).toBe(0)
    expect(laneOffset(0, 2)).toBe(-HALF)
    expect(laneOffset(1, 2)).toBe(HALF)
    expect(laneOffset(0, 3)).toBe(-LANE_SPACING)
    expect(laneOffset(2, 3)).toBe(LANE_SPACING)
  })
})
