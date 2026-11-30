/** Screen pixels within which runs of two lines count as one track, at the zoom they are compared at. */
export const MERGE_DISTANCE = 4
/** Runs turning more than this, in degrees, cross each other rather than run alongside. */
const MAX_ANGLE = 15
/** Spacing of the samples along a run, in screen pixels. */
const SAMPLE_STEP = 2
const MAX_LATITUDE = 85
const COS_PARALLEL = Math.cos((MAX_ANGLE * Math.PI) / 180)

/** A piece of a line's geometry, as [lon, lat] pairs, with the colour the line is drawn in. */
export interface Run {
  /** The line the run belongs to. Runs of one line are never merged with each other. */
  line: string
  colour: string
  coordinates: readonly [number, number][]
}

interface Sample {
  run: number
  x: number
  y: number
  ux: number
  uy: number
}

/** The Web Mercator position of a point, in pixels, at a zoom: a 512 px world at zoom 0. */
export function toPixels([lon, lat]: [number, number], zoom: number): [number, number] {
  const size = 512 * 2 ** zoom
  const phi = (Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat)) * Math.PI) / 180
  return [((lon + 180) / 360) * size, (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) * (size / 2)]
}

/**
 * The colours of the track each run is on, at a zoom. Runs of different lines that pass within MERGE_DISTANCE
 * pixels of each other and point the same way are one track, and every run on a track gets the colours of all
 * of them, in input order, each colour once. A run whose result has one colour is not shared.
 */
export function sharedTrackColours(runs: readonly Run[], zoom: number): string[][] {
  const parent = runs.map((_, index) => index)
  const find = (index: number): number => {
    let root = index
    while (parent[root] !== root) root = parent[root]
    parent[index] = root
    return root
  }
  const samples: Sample[] = []
  const cells = new Map<string, Sample[]>()
  runs.forEach((run, index) => {
    const points = run.coordinates.map((point) => toPixels(point, zoom))
    for (let at = 0; at + 1 < points.length; at++) {
      const [ax, ay] = points[at]
      const [bx, by] = points[at + 1]
      const length = Math.hypot(bx - ax, by - ay)
      if (length === 0) continue
      const ux = (bx - ax) / length
      const uy = (by - ay) / length
      const steps = Math.max(1, Math.ceil(length / SAMPLE_STEP))
      for (let step = 0; step <= steps; step++) {
        const t = step / steps
        const sample: Sample = { run: index, x: ax + (bx - ax) * t, y: ay + (by - ay) * t, ux, uy }
        samples.push(sample)
        const key = `${Math.floor(sample.x / MERGE_DISTANCE)},${Math.floor(sample.y / MERGE_DISTANCE)}`
        cells.set(key, [...(cells.get(key) ?? []), sample])
      }
    }
  })
  for (const sample of samples) {
    const cx = Math.floor(sample.x / MERGE_DISTANCE)
    const cy = Math.floor(sample.y / MERGE_DISTANCE)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const other of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (runs[other.run].line === runs[sample.run].line) continue
          const distance2 = (other.x - sample.x) ** 2 + (other.y - sample.y) ** 2
          if (distance2 > MERGE_DISTANCE * MERGE_DISTANCE) continue
          if (Math.abs(other.ux * sample.ux + other.uy * sample.uy) < COS_PARALLEL) continue
          const a = find(sample.run)
          const b = find(other.run)
          if (a !== b) parent[a] = b
        }
      }
    }
  }
  const tracks = new Map<number, string[]>()
  runs.forEach((run, index) => {
    const root = find(index)
    const colours = tracks.get(root) ?? []
    if (!colours.includes(run.colour)) colours.push(run.colour)
    tracks.set(root, colours)
  })
  return runs.map((_, index) => [...(tracks.get(find(index)) ?? [])])
}

/** Spacing between the lanes of lines running along one track, in screen pixels: 4 px line, 2 px casing each side. */
export const LANE_SPACING = 8

/** The screen offset, in pixels, of lane `index` out of `count` lanes, centred on the track. */
export function laneOffset(index: number, count: number): number {
  return (index - (count - 1) / 2) * LANE_SPACING
}
