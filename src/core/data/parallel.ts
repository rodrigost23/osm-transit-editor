/** Screen pixels within which runs of two lines count as one track, at the zoom they are compared at. */
export const MERGE_DISTANCE = 8
/** Runs turning more than this, in degrees, cross each other rather than run alongside. */
const MAX_ANGLE = 15
/** Spacing of the samples along a run, in screen pixels. */
export const SAMPLE_STEP = 6
const MAX_LATITUDE = 85
const COS_PARALLEL = Math.cos((MAX_ANGLE * Math.PI) / 180)
/** Runs whose real positions across a corridor differ by less than this, in pixels, count as one track. */
const SAME_TRACK = 1.5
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

/** The [lon, lat] of a position in pixels at a zoom, the inverse of toPixels. */
export function fromPixels([x, y]: [number, number], zoom: number): [number, number] {
  const size = 512 * 2 ** zoom
  return [(x / size) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI]
}

/** The screen offset, in pixels, of lane `index` out of `count` lanes, centred on the track. */
export function laneOffset(index: number, count: number, spacing = LANE_SPACING): number {
  return (index - (count - 1) / 2) * spacing
}

/** The widest a bundle of lines along one track is drawn, in screen pixels. */
const MAX_BUNDLE = 10

/**
 * Where a sample of a line is drawn: on the made-up line (the spine) of its track at (x, y), moved across it, along
 * the unit vector (nx, ny), by the centre of the lines there plus the lane of the line.
 */
export interface Anchor {
  x: number
  y: number
  nx: number
  ny: number
  shift: number
  lane: number
}

/**
 * The width of a line, and the spacing of the lanes, where `count` lines run along one track at a zoom: thinner
 * the further out the map is, and thinner where many lines share the track so they fit in MAX_BUNDLE.
 */
export function laneWidth(zoom: number, count: number): number {
  const byZoom = Math.max(1.5, Math.min(LANE_SPACING, 1.5 + (zoom - 10) * 0.5))
  return Math.round(Math.max(1, Math.min(byZoom, MAX_BUNDLE / Math.max(1, count))) * 2) / 2
}

/** How many samples either side of a sample the lines of a stretch are counted over, so the lanes do not flicker. */
const REACH = 3
/** How much closer, in pixels, another spine has to be for a line to leave the one it is on. */
const STICK = 4
/** How many samples either side the centre of the lines on a spine is averaged over. */
const SMOOTH = 5
/** The direction runs are oriented by: east, a little south. */
const REFERENCE = [Math.cos(0.35), Math.sin(0.35)]

/**
 * The offset, in screen pixels, of each run at samples spread evenly along it, one every SAMPLE_STEP pixels
 * or so, at a zoom: sample k of N lies at k / (N - 1) of the run's length. Offsets are to the right of the
 * run's own direction, as the map draws them.
 *
 * The runs that lie side by side are drawn along one made-up line, the spine: the longest run of a place is
 * the spine, and every other run that stays within MERGE_DISTANCE pixels of it and points the same way (either
 * way along it) is drawn on it. A line is drawn on its lane, LANE_SPACING pixels from its neighbours' and
 * centred on where the lines really lie across the spine. The lanes of a stretch of the spine are ordered once,
 * from where the lines really lie across it, so lines keep their order along the whole stretch.
 * A run alone has offset 0.
 */
export function laneProfiles(runs: readonly Run[], zoom: number): number[][] {
  return laneLayout(runs, zoom).offsets
}

/** The offsets of laneProfiles, and the width each run is drawn at, at the same samples. */
export function laneLayout(runs: readonly Run[], zoom: number): { offsets: number[][]; widths: number[][]; anchors: Anchor[][] } {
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

  // Each line gets a number in the order of the line names, which breaks ties between lines in one lane order.
  const names = [...new Set(runs.map((run) => run.line))].sort()
  const lineOf = runs.map((run) => names.indexOf(run.line))

  // The spine is grown run by run, the longest first: a sample within MERGE_DISTANCE of a spine sample of another
  // run, pointing the same way, belongs to it; any other sample starts a spine of its own.
  const cells = new Map<string, number[]>()
  const cellOf = (x: number, y: number): [number, number] => [Math.floor(x / MERGE_DISTANCE), Math.floor(y / MERGE_DISTANCE)]
  // Which way a run counts as pointing along its track, so lines running one way or the other order their lanes alike:
  // the way it mostly points to the east (a little to the south, so no track is exactly across it).
  const sign = runs.map((_, run) => (indices[run].reduce((total, index) => total + samples[index].ux * REFERENCE[0] + samples[index].uy * REFERENCE[1], 0) >= 0 ? 1 : -1))
  const axis = (index: number): [number, number] => [sign[samples[index].run] * samples[index].ux, sign[samples[index].run] * samples[index].uy]
  const spineOf = new Array<number>(samples.length).fill(-1)
  const across = new Array<number>(samples.length).fill(0)
  const order = runs.map((_, index) => index).sort((a, b) => indices[b].length - indices[a].length || a - b)
  for (const run of order) {
    let lastRun = -1
    for (const index of indices[run]) {
      const sample = samples[index]
      if (sample.ux === 0 && sample.uy === 0) { spineOf[index] = index; continue }
      const [cx, cy] = cellOf(sample.x, sample.y)
      let best = -1
      let bestDistance = 2 * MERGE_DISTANCE
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const other of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
            const spine = samples[other]
            if (spine.run === run) continue
            if (Math.abs(spine.ux * sample.ux + spine.uy * sample.uy) < COS_PARALLEL) continue
            // A line stays on the spine it was on, unless another is clearly closer: it does not hop between tracks.
            const distance = Math.hypot(spine.x - sample.x, spine.y - sample.y) - (spine.run === lastRun ? STICK : 0)
            if (distance < bestDistance) [best, bestDistance] = [other, distance]
          }
        }
      }
      lastRun = best >= 0 ? samples[best].run : -1
      if (best >= 0) {
        spineOf[index] = best
        const spine = samples[best]
        const [ax, ay] = axis(best)
        across[index] = (sample.x - spine.x) * -ay + (sample.y - spine.y) * ax
      } else {
        spineOf[index] = index
        const key = `${cx},${cy}`
        cells.set(key, [...(cells.get(key) ?? []), index])
      }
    }
  }

  // The samples drawn on each spine sample, and where each spine sample lies in its run.
  const onSpine = new Map<number, number[]>()
  samples.forEach((_, index) => onSpine.set(spineOf[index], [...(onSpine.get(spineOf[index]) ?? []), index]))
  const position = new Map<number, number>()
  indices.forEach((run) => run.forEach((index, k) => position.set(index, k)))
  const linesAt = (spine: number): Set<number> => new Set((onSpine.get(spine) ?? []).map((index) => lineOf[samples[index].run]))
  // The lines of the stretch a spine sample is in: those on the spine samples within REACH of it along its run.
  const keyOf = new Map<number, string>()
  const stretchLines = (spine: number): number[] => {
    const run = indices[samples[spine].run]
    const at = position.get(spine)!
    const lines = new Set<number>()
    for (let k = Math.max(0, at - REACH); k <= Math.min(run.length - 1, at + REACH); k++) {
      if (spineOf[run[k]] === run[k]) for (const line of linesAt(run[k])) lines.add(line)
    }
    return [...lines].sort((a, b) => a - b)
  }
  for (const spine of new Set(spineOf)) keyOf.set(spine, stretchLines(spine).join(','))

  // Lanes: a stretch is a run of spine samples with the same lines; its lines are ordered by where they really lie
  // across the spine, lines less than SAME_TRACK apart count as one track and go by line number.
  const lane = new Map<number, Map<number, number>>()
  const count = new Map<number, number>()
  for (const run of indices) {
    let k = 0
    while (k < run.length) {
      if (spineOf[run[k]] !== run[k]) { k++; continue }
      const key = keyOf.get(run[k])!
      let end = k
      while (end + 1 < run.length && (spineOf[run[end + 1]] !== run[end + 1] || keyOf.get(run[end + 1]) === key)) end++
      const sums = new Map<number, { sum: number; n: number }>()
      for (let at = k; at <= end; at++) {
        if (spineOf[run[at]] !== run[at]) continue
        for (const index of onSpine.get(run[at]) ?? []) {
          const entry = sums.get(lineOf[samples[index].run]) ?? { sum: 0, n: 0 }
          entry.sum += across[index]
          entry.n++
          sums.set(lineOf[samples[index].run], entry)
        }
      }
      const items = stretchLines(run[k]).map((line) => ({ line, real: sums.has(line) ? sums.get(line)!.sum / sums.get(line)!.n : 0 }))
      items.sort((a, b) => a.real - b.real)
      const tracks: (typeof items)[] = []
      for (const item of items) {
        const last = tracks.at(-1)
        if (last && item.real - last[last.length - 1].real < SAME_TRACK) last.push(item)
        else tracks.push([item])
      }
      const rank = new Map(tracks.flatMap((track) => track.sort((a, b) => a.line - b.line)).map((item, at) => [item.line, at]))
      for (let at = k; at <= end; at++) {
        if (spineOf[run[at]] !== run[at]) continue
        lane.set(run[at], rank)
        count.set(run[at], items.length)
      }
      k = end + 1
    }
  }

  // Where the lines of a spine sample really lie across it, on average, smoothed along the spine so the lanes follow
  // the bundle of tracks without stepping where a line joins or leaves.
  const centre = new Map<number, number>()
  for (const spine of new Set(spineOf)) {
    const perLine = new Map<number, { sum: number; n: number }>()
    for (const index of onSpine.get(spine) ?? []) {
      const entry = perLine.get(lineOf[samples[index].run]) ?? { sum: 0, n: 0 }
      entry.sum += across[index]
      entry.n++
      perLine.set(lineOf[samples[index].run], entry)
    }
    centre.set(spine, [...perLine.values()].reduce((total, entry) => total + entry.sum / entry.n, 0) / perLine.size)
  }
  for (const run of indices) {
    const own = run.filter((index) => spineOf[index] === index)
    const raw = own.map((index) => centre.get(index)!)
    own.forEach((index, at) => {
      let sum = 0
      let n = 0
      for (let k = Math.max(0, at - SMOOTH); k <= Math.min(own.length - 1, at + SMOOTH); k++) [sum, n] = [sum + raw[k], n + 1]
      centre.set(index, sum / n)
    })
  }
  const widthAt = (index: number) => {
    const spine = spineOf[index]
    return laneWidth(zoom, lane.has(spine) ? count.get(spine)! : 1)
  }
  const widths = indices.map((run) => run.map(widthAt))
  const offsets = indices.map((run) =>
    run.map((index) => {
      const spine = spineOf[index]
      const sample = samples[index]
      const ranks = lane.get(spine)
      if (!ranks || count.get(spine)! < 2 || (sample.ux === 0 && sample.uy === 0)) return 0
      const target = centre.get(spine)! + laneOffset(ranks.get(lineOf[sample.run]) ?? 0, count.get(spine)!, widthAt(index))
      // The move is across the spine; offsets are to the right of the run's own direction.
      const [ax, ay] = axis(spine)
      const along = -ay * -sample.uy + ax * sample.ux
      return (target - across[index]) * along + 0
    }),
  )
  const anchors: Anchor[][] = indices.map((run) =>
    run.map((index) => {
      const spine = spineOf[index]
      const sample = samples[index]
      const ranks = lane.get(spine)
      if (!ranks || count.get(spine)! < 2 || (sample.ux === 0 && sample.uy === 0)) return { x: sample.x, y: sample.y, nx: 0, ny: 0, shift: 0, lane: 0 }
      const [ax, ay] = axis(spine)
      return {
        x: samples[spine].x,
        y: samples[spine].y,
        nx: -ay,
        ny: ax,
        shift: centre.get(spine)!,
        lane: laneOffset(ranks.get(lineOf[sample.run]) ?? 0, count.get(spine)!, widthAt(index)),
      }
    }),
  )
  return { offsets, widths, anchors }
}
