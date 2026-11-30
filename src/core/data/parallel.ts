/** Screen pixels within which runs of two lines count as one track, at the zoom they are compared at. */
export const MERGE_DISTANCE = 8
/** Runs turning more than this, in degrees, cross each other rather than run alongside. */
const MAX_ANGLE = 15
/** Spacing of the samples along a run, in screen pixels. */
export const SAMPLE_STEP = 6
const MAX_LATITUDE = 85
const COS_PARALLEL = Math.cos((MAX_ANGLE * Math.PI) / 180)

/** Spacing between the lanes of lines running along one track, in screen pixels: the width of an overview line. */
export const LANE_SPACING = 3

/** A piece of a line's geometry, as [lon, lat] pairs. */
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

/** The screen offset, in pixels, of lane `index` out of `count` lanes, centred on the track. */
export function laneOffset(index: number, count: number): number {
  return (index - (count - 1) / 2) * LANE_SPACING
}

/**
 * The lane of each run at samples spread evenly along it, one every SAMPLE_STEP pixels or so, at a zoom: sample
 * k of N lies at k / (N - 1) of the run's length. Where runs of different lines pass within MERGE_DISTANCE
 * pixels of each other and point the same way, they are on one track there, and each line takes a lane in
 * the order of the line names, so the order along a corridor never changes. A run alone has offset 0.
 */
export function laneProfiles(runs: readonly Run[], zoom: number): number[][] {
  const samples: Sample[] = []
  const indices: number[][] = runs.map(() => [])
  runs.forEach((run, index) => {
    const points = run.coordinates.map((point) => toPixels(point, zoom))
    const cumulative = [0]
    for (let at = 1; at < points.length; at++) {
      cumulative.push(cumulative[at - 1] + Math.hypot(points[at][0] - points[at - 1][0], points[at][1] - points[at - 1][1]))
    }
    const total = cumulative[cumulative.length - 1]
    const count = Math.max(2, Math.ceil(total / SAMPLE_STEP) + 1)
    let segment = 1
    for (let k = 0; k < count; k++) {
      const distance = (total * k) / (count - 1)
      while (segment < points.length - 1 && cumulative[segment] < distance) segment++
      const [ax, ay] = points[segment - 1]
      const [bx, by] = points[segment]
      const length = cumulative[segment] - cumulative[segment - 1]
      const t = length === 0 ? 0 : (distance - cumulative[segment - 1]) / length
      indices[index].push(samples.length)
      samples.push({
        run: index,
        x: ax + (bx - ax) * t,
        y: ay + (by - ay) * t,
        ux: length === 0 ? 0 : (bx - ax) / length,
        uy: length === 0 ? 0 : (by - ay) / length,
      })
    }
  })

  const cells = new Map<string, number[]>()
  const cellOf = (sample: Sample): [number, number] => [Math.floor(sample.x / MERGE_DISTANCE), Math.floor(sample.y / MERGE_DISTANCE)]
  samples.forEach((sample, index) => {
    const [cx, cy] = cellOf(sample)
    const key = `${cx},${cy}`
    const cell = cells.get(key)
    if (cell) cell.push(index)
    else cells.set(key, [index])
  })
  // Each line gets a number in the order of the line names, so lanes are given by sorting numbers.
  const names = [...new Set(runs.map((run) => run.line))].sort()
  const lineOf = runs.map((run) => names.indexOf(run.line))
  // For each sample, the nearest sample of each other line within MERGE_DISTANCE, pointing the same way.
  const near: Map<number, number>[] = samples.map((sample, index) => {
    const [cx, cy] = cellOf(sample)
    const result = new Map<number, { index: number; distance: number }>()
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const otherIndex of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
          const other = samples[otherIndex]
          if (lineOf[other.run] === lineOf[samples[index].run]) continue
          const distance = (other.x - sample.x) ** 2 + (other.y - sample.y) ** 2
          if (distance > MERGE_DISTANCE * MERGE_DISTANCE) continue
          if (Math.abs(other.ux * sample.ux + other.uy * sample.uy) < COS_PARALLEL) continue
          const best = result.get(lineOf[other.run])
          if (!best || distance < best.distance) result.set(lineOf[other.run], { index: otherIndex, distance })
        }
      }
    }
    return new Map([...result].map(([line, { index: nearest }]) => [line, nearest]))
  })
  // The lines on the track at a sample: its own, the ones close to it, and the ones close to those, which
  // are within twice the distance, so a chain of three tracks is one corridor. Only what lies around the
  // sample counts, so a corridor that changes along its length changes lanes where it changes.
  const lanesAt = (index: number): number => {
    const own = lineOf[samples[index].run]
    const lines = new Set([own])
    for (const [line, nearest] of near[index]) {
      lines.add(line)
      for (const far of near[nearest].keys()) lines.add(far)
    }
    const sorted = [...lines].sort((x, y) => x - y)
    return laneOffset(sorted.indexOf(own), sorted.length)
  }
  return indices.map((run) => run.map(lanesAt))
}
