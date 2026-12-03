import { describe, expect, it } from 'vitest'
import { linesToGeoJSON, type RouteSource } from '@/core/data/geojson'
import { OFFSET_STEP, profileParts, smoothOffsets } from '@/core/data/lanes'
import { LANE_SPACING } from '@/core/data/parallel'

const ZOOM = 13
// One pixel at the equator, in degrees, at ZOOM.
const PIXEL = 360 / (512 * 2 ** ZOOM)
const HALF = LANE_SPACING / 2
type Point = [number, number]

function route(id: number, ref: string, pieces: Point[][], ways: number[]): RouteSource {
  return {
    id,
    tags: { route: 'subway', ref, network: 'N', operator: 'O', colour: ['#ff0000', '#00ff00', '#0000ff', '#ffaa00'][id - 1] },
    lines: pieces,
    ways,
  }
}

type Drawn = ReturnType<typeof linesToGeoJSON>['features']

/** The features drawn for one line, in order. */
function drawn(routes: RouteSource[], ref: string): Drawn {
  return linesToGeoJSON(routes, ZOOM).features.filter((feature) => feature.properties.ref === ref)
}

/** The latitude of a polyline at a longitude, and which way it runs there (1 east, -1 west). */
function latitudeAt(points: readonly Point[], lon: number): { lat: number; direction: number } | undefined {
  for (let at = 1; at < points.length; at++) {
    const [a, b] = [points[at - 1], points[at]]
    if (Math.min(a[0], b[0]) <= lon && lon <= Math.max(a[0], b[0]) && a[0] !== b[0]) {
      return { lat: a[1] + ((b[1] - a[1]) * (lon - a[0])) / (b[0] - a[0]), direction: b[0] > a[0] ? 1 : -1 }
    }
  }
  return undefined
}

/** How far, in pixels, the line drawn at a longitude lies to the right of its own track there. */
function offsetAt(routes: RouteSource[], ref: string, lon: number): number {
  const original = routes.find((candidate) => candidate.tags.ref === ref)!.lines.map((line) => latitudeAt(line, lon)).find((found) => found)
  const feature = drawn(routes, ref).map((item) => latitudeAt(item.geometry.coordinates, lon)).find((found) => found)
  if (!original || !feature) throw new Error(`nothing drawn at ${lon}`)
  return Math.round(((original.lat - feature.lat) / PIXEL) * original.direction * 2) / 2 + 0
}

describe('smoothOffsets', () => {
  it('leaves a constant lane as it is, and starts from what lies past the ends', () => {
    expect(smoothOffsets([1.5, 1.5, 1.5, 1.5], 1.5, 1.5)).toEqual([1.5, 1.5, 1.5, 1.5])
    const ends = smoothOffsets(new Array<number>(40).fill(0), 3, -3)
    expect(ends[0]).toBeGreaterThan(0)
    expect(ends[ends.length - 1]).toBeLessThan(0)
    expect(ends[20]).toBe(0)
  })

  it('moves from one lane to the next by a small amount per sample', () => {
    const smooth = smoothOffsets([...new Array<number>(30).fill(0), ...new Array<number>(30).fill(3)], 0, 3)
    for (let at = 1; at < smooth.length; at++) {
      expect(smooth[at]).toBeGreaterThanOrEqual(smooth[at - 1])
      expect(smooth[at] - smooth[at - 1]).toBeLessThanOrEqual(OFFSET_STEP)
    }
    expect(smooth[0]).toBe(0)
    expect(smooth[59]).toBe(3)
  })
})

describe('profileParts', () => {
  const line: Point[] = [[0, 0], [1, 0]]

  it('returns a piece with one lane whole, rounded to a step', () => {
    expect(profileParts(line, ZOOM, [1.4, 1.4, 1.4])).toEqual([{ coordinates: line, offset: 1.5 }])
  })

  it('cuts a piece where the lane changes, the parts joined end to end', () => {
    const offsets = [0, 0, 0, 0.5, 1, 1.5, 1.5, 1.5, 1.5]
    const parts = profileParts(line, ZOOM, offsets)
    expect(parts.map((part) => part.offset)).toEqual([0, 0.5, 1, 1.5])
    expect(parts[0].coordinates[0]).toEqual([0, 0])
    expect(parts.at(-1)!.coordinates.at(-1)).toEqual([1, 0])
    for (let at = 1; at < parts.length; at++) {
      expect(parts[at].coordinates[0]).toEqual(parts[at - 1].coordinates.at(-1))
    }
  })

  it('keeps a bend of the piece inside the part that covers it', () => {
    const bent: Point[] = [[0, 0], [0.5, 0], [0.5, 0.5]]
    const parts = profileParts(bent, ZOOM, [0, 0, 1.5, 1.5])
    expect(parts.some((part) => part.coordinates.some(([x, y]) => x === 0.5 && y === 0))).toBe(true)
    expect(parts.at(-1)!.coordinates.at(-1)).toEqual([0.5, 0.5])
  })
})

describe('lanes along lines', () => {
  it('puts lines sharing one piece in two lanes, side by side, and a lone piece at the centre', () => {
    const red = route(1, 'R', [[[0, 0], [1, 0]], [[1, 0], [2, 0]]], [1, 2])
    const green = route(2, 'G', [[[0, 0], [1, 0]], [[1, 0], [1.5, 0.3]]], [1, 3])
    const routes = [red, green]
    expect(offsetAt(routes, 'G', 0.5)).toBe(-HALF)
    expect(offsetAt(routes, 'R', 0.5)).toBe(HALF)
    expect(offsetAt(routes, 'R', 1.5)).toBe(0)
  })

  it('moves a line between lanes smoothly where its neighbour leaves, with no jump at the joint', () => {
    const red = route(1, 'R', [[[0, 0], [1, 0]], [[1, 0], [2, 0]]], [1, 2])
    const green = route(2, 'G', [[[0, 0], [1, 0]], [[1, 0], [1.5, 0.3]]], [1, 3])
    const features = drawn([red, green], 'R')
    const before = features.filter(({ geometry }) => geometry.coordinates.at(-1)![0] === 1 && geometry.coordinates[0][0] < 1)
    const after = features.filter(({ geometry }) => geometry.coordinates[0][0] === 1)
    // The parts ending at the joint and starting from it are in about the same lane.
    expect(before).toHaveLength(1)
    expect(after).toHaveLength(1)
    expect(Math.abs(before[0].properties.offset - after[0].properties.offset)).toBeLessThanOrEqual(OFFSET_STEP)
    // The lane changes along parts no longer than the ramp, in steps of at most one OFFSET_STEP.
    const offsets = features.map((feature) => feature.properties.offset)
    for (let at = 1; at < offsets.length; at++) expect(Math.abs(offsets[at] - offsets[at - 1])).toBeLessThanOrEqual(HALF)
    expect(offsets.at(-1)).toBe(0)
  })

  it('puts lines drawn in opposite directions on opposite sides of the track', () => {
    const east = route(1, 'E', [[[0, 0], [1, 0]]], [1])
    const west = route(2, 'W', [[[1, 0], [0, 0]]], [1])
    // Offsets lie to the left of each line's own direction: equal values are opposite sides of the track.
    expect(offsetAt([east, west], 'E', 0.5)).toBe(-HALF)
    expect(offsetAt([east, west], 'W', 0.5)).toBe(-HALF)
  })

  it('moves tracks mapped a few pixels apart, including a chain of three, onto lanes, and leaves distant ones alone', () => {
    // Tracks 2 px apart: A lies 2 px south of B and C 2 px north, and each moves to its lane, 3 px apart.
    const lines = [
      route(1, 'A', [[[0, 0], [1, 0]]], [1]),
      route(2, 'B', [[[0, 2 * PIXEL], [1, 2 * PIXEL]]], [2]),
      route(3, 'C', [[[0, 4 * PIXEL], [1, 4 * PIXEL]]], [3]),
    ]
    // Going east, a positive offset is to the south: A, the southernmost, takes the last lane.
    expect(lines.map((line) => offsetAt(lines, line.tags.ref!, 0.5))).toEqual([1, 0, -1])
    const far = route(4, 'F', [[[0, 60 * PIXEL], [1, 60 * PIXEL]]], [4])
    expect(offsetAt([...lines, far], 'F', 0.5)).toBe(0)
  })

  it('keeps tracks mapped apart in their real order, whatever the names', () => {
    // The north track is named Z and the south one A: names would put A in the north lane.
    const north = route(1, 'Z', [[[0, 2 * PIXEL], [1, 2 * PIXEL]]], [1])
    const south = route(2, 'A', [[[0, 0], [1, 0]]], [2])
    expect(offsetAt([north, south], 'Z', 0.5)).toBeLessThan(offsetAt([north, south], 'A', 0.5) + 3)
    // Z is north of A by 2 px, and ends up in the north lane: its offset is smaller (more to the left).
    expect(offsetAt([north, south], 'Z', 0.5)).toBe(-0.5)
    expect(offsetAt([north, south], 'A', 0.5)).toBe(0.5)
  })

  it('draws every piece of a line from end to end, with no part left out or detached', () => {
    const red = route(1, 'R', [[[0, 0], [1, 0]]], [1])
    const green = route(2, 'G', [[[0, 0], [0.5, 0]], [[0.5, 0], [1, 0]]], [2, 3])
    const features = drawn([red, green], 'G')
    expect(features[0].geometry.coordinates[0][0]).toBeCloseTo(0, 6)
    expect(features.at(-1)!.geometry.coordinates.at(-1)![0]).toBeCloseTo(1, 6)
    for (const feature of features) expect(feature.geometry.coordinates.length).toBeGreaterThanOrEqual(2)
    // The two pieces of the green line meet in about the same place, in the same lane.
    const [left] = features.filter(({ geometry }) => Math.abs(geometry.coordinates.at(-1)![0] - 0.5) < PIXEL)
    const [right] = features.filter(({ geometry }) => Math.abs(geometry.coordinates[0][0] - 0.5) < PIXEL)
    expect(Math.abs(left.geometry.coordinates.at(-1)![1] - right.geometry.coordinates[0][1])).toBeLessThan(PIXEL)
  })
})
