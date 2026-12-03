/** Screen pixels within which runs of two lines count as one track, at the zoom they are compared at. */
export const MERGE_DISTANCE = 8
/** Runs turning more than this, in degrees, cross each other rather than run alongside. */
const MAX_ANGLE = 15
/** Spacing of the samples along a run, in screen pixels. */
export const SAMPLE_STEP = 6
const MAX_LATITUDE = 85
const COS_PARALLEL = Math.cos((MAX_ANGLE * Math.PI) / 180)
/** How far along a track, in pixels, the lines of one corridor are looked for from a sample. */
const WINDOW = 12
/** Runs whose real positions across a corridor differ by less than this, in pixels, count as one track. */
const SAME_TRACK = 1.5
/** How many samples ahead and behind a corridor are looked at to see which way a line leaves it. */
const LOOKAHEAD = 10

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

/** How strongly a sample is pulled onto the lanes of a corridor: full when the tracks nearly coincide, none at MERGE_DISTANCE. */
function pull(distance: number): number {
  return Math.max(0, Math.min(1, (MERGE_DISTANCE - distance) / (MERGE_DISTANCE / 2)))
}

/**
 * The offset, in screen pixels, of each run at samples spread evenly along it, one every SAMPLE_STEP pixels
 * or so, at a zoom: sample k of N lies at k / (N - 1) of the run's length. Offsets are to the right of the
 * run's own direction, as the map draws them.
 *
 * Where runs of different lines pass within MERGE_DISTANCE pixels of each other and point the same way, they
 * run along one corridor: the lines of a corridor are those linked by a chain of such runs, along a short
 * stretch of it. A corridor stretch has its lines in lanes LANE_SPACING apart, centred on the corridor. The
 * order of the lanes is decided once for the stretch, from where the lines really lie across it (so separately
 * mapped tracks keep their order) and, for lines on the same track, from the side each line leaves to, so
 * lines do not cross where they part. Each line is moved from where it really lies to its lane, so tracks mapped
 * apart are drawn together. A run alone has offset 0.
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
  // Each line gets a number in the order of the line names, which breaks ties between lines that part the same way.
  const names = [...new Set(runs.map((run) => run.line))].sort()
  const lineOf = runs.map((run) => names.indexOf(run.line))
  // For each sample, the nearest sample of each other line within MERGE_DISTANCE, pointing the same way.
  const near: Map<number, { index: number; distance: number }>[] = samples.map((sample, index) => {
    const [cx, cy] = cellOf(sample)
    const result = new Map<number, { index: number; distance: number }>()
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const otherIndex of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
          const other = samples[otherIndex]
          if (lineOf[other.run] === lineOf[samples[index].run]) continue
          const distance = Math.hypot(other.x - sample.x, other.y - sample.y)
          if (distance > MERGE_DISTANCE) continue
          if (Math.abs(other.ux * sample.ux + other.uy * sample.uy) < COS_PARALLEL) continue
          const best = result.get(lineOf[other.run])
          if (!best || distance < best.distance) result.set(lineOf[other.run], { index: otherIndex, distance })
        }
      }
    }
    return result
  })

  // The lines on the corridor at each sample, found along the chain of near samples within WINDOW of it, and the
  // nearest sample of each of them: the positions the corridor's centre is taken from.
  const peers: number[][] = []
  const keys: string[] = []
  samples.forEach((sample, index) => {
    const nearest = new Map<number, { index: number; distance: number }>([[lineOf[sample.run], { index, distance: 0 }]])
    const seen = new Set([index])
    const pending = [index]
    while (pending.length > 0) {
      const current = pending.pop()!
      for (const { index: otherIndex } of near[current].values()) {
        if (seen.has(otherIndex)) continue
        const other = samples[otherIndex]
        if (Math.abs((other.x - sample.x) * sample.ux + (other.y - sample.y) * sample.uy) > WINDOW) continue
        seen.add(otherIndex)
        pending.push(otherIndex)
        const distance = Math.hypot(other.x - sample.x, other.y - sample.y)
        const best = nearest.get(lineOf[other.run])
        if (!best || distance < best.distance) nearest.set(lineOf[other.run], { index: otherIndex, distance })
      }
    }
    const lines = [...nearest.keys()].sort((x, y) => x - y)
    keys.push(lines.length > 1 ? lines.join(',') : '')
    peers.push(lines.map((line) => nearest.get(line)!.index))
  })

  // A stretch of a run with the same lines on it is a piece of a corridor; pieces of different runs that touch
  // and have the same lines are one corridor stretch.
  const pieceOf = new Array<number>(samples.length).fill(-1)
  const pieces: { run: number; from: number; to: number; key: string }[] = []
  indices.forEach((run, runIndex) => {
    let start = 0
    for (let k = 1; k <= run.length; k++) {
      if (k < run.length && keys[run[k]] === keys[run[start]]) continue
      if (keys[run[start]] !== '') {
        for (let at = start; at < k; at++) pieceOf[run[at]] = pieces.length
        pieces.push({ run: runIndex, from: start, to: k - 1, key: keys[run[start]] })
      }
      start = k
    }
  })
  const parent = pieces.map((_, index) => index)
  const root = (index: number): number => {
    while (parent[index] !== index) index = parent[index] = parent[parent[index]]
    return index
  }
  samples.forEach((_, index) => {
    if (pieceOf[index] < 0) return
    for (const { index: other } of near[index].values()) {
      if (pieceOf[other] >= 0 && keys[other] === keys[index]) parent[root(pieceOf[index])] = root(pieceOf[other])
    }
  })
  const corridors = new Map<number, number[]>()
  pieces.forEach((_, index) => corridors.set(root(index), [...(corridors.get(root(index)) ?? []), index]))

  // Where each run starts and ends, so a line can be followed from one run into the next to see where it goes.
  const joints = new Map<string, { run: number; atStart: boolean }[]>()
  const jointKey = (run: number, point: readonly [number, number]) => `${lineOf[run]}|${point[0]},${point[1]}`
  runs.forEach((run, index) => {
    for (const [point, atStart] of [[run.coordinates[0], true], [run.coordinates[run.coordinates.length - 1], false]] as const) {
      const key = jointKey(index, point)
      joints.set(key, [...(joints.get(key) ?? []), { run: index, atStart }])
    }
  })
  /** The positions of up to LOOKAHEAD samples of a line past the end (or before the start) of a run, in order. */
  const beyond = (runIndex: number, atEnd: boolean): Sample[] => {
    const result: Sample[] = []
    const visited = new Set([runIndex])
    let current = runIndex
    let forward = atEnd
    for (let hops = 0; hops < 4 && result.length < LOOKAHEAD; hops++) {
      const run = runs[current]
      const point = forward ? run.coordinates[run.coordinates.length - 1] : run.coordinates[0]
      const next = (joints.get(jointKey(current, point)) ?? []).find((joint) => !visited.has(joint.run))
      if (!next) break
      visited.add(next.run)
      const list = next.atStart ? indices[next.run] : [...indices[next.run]].reverse()
      for (const index of list) if (result.length < LOOKAHEAD) result.push(samples[index])
      current = next.run
      forward = next.atStart
    }
    return result
  }

  const profiles = indices.map((run) => run.map(() => 0))
  for (const ids of corridors.values()) {
    const lines = pieces[ids[0]].key.split(',').map(Number)
    // The direction of the corridor, as the runs run mostly west to east (or north to south), and its right-hand side.
    let dx = 0
    let dy = 0
    for (const id of ids) {
      const { run, from, to } = pieces[id]
      for (let k = from; k <= to; k++) {
        const { ux, uy } = samples[indices[run][k]]
        const flip = ux > 0 || (ux === 0 && uy >= 0) ? 1 : -1
        dx += flip * ux
        dy += flip * uy
      }
    }
    const norm = Math.hypot(dx, dy)
    ;[dx, dy] = norm === 0 ? [1, 0] : [dx / norm, dy / norm]
    const [nx, ny] = [-dy, dx]
    const across = (index: number) => samples[index].x * nx + samples[index].y * ny
    // How far to the right of the corridor's centre each sample really lies.
    const delta = new Map<number, number>()
    const really = new Map<number, number[]>()
    const leaving = new Map<number, number[]>()
    for (const id of ids) {
      const { run, from, to } = pieces[id]
      const line = lineOf[run]
      let sum = 0
      for (let k = from; k <= to; k++) {
        const index = indices[run][k]
        const centre = peers[index].reduce((total, peer) => total + across(peer), 0) / peers[index].length
        delta.set(index, across(index) - centre)
        sum += across(index) - centre
      }
      really.set(line, [...(really.get(line) ?? []), sum / (to - from + 1)])
      // The side the line goes to past the corridor: where its samples before the start and after the end lie, across
      // the corridor's local direction there.
      const sides: number[] = []
      for (const [edge, atEnd] of [[to, true], [from, false]] as const) {
        const origin = samples[indices[run][edge]]
        const run_ = indices[run]
        const own = atEnd ? run_.slice(edge + 1, edge + 1 + LOOKAHEAD).map((index) => samples[index]) : run_.slice(Math.max(0, edge - LOOKAHEAD), edge).reverse().map((index) => samples[index])
        const onward = own.length < LOOKAHEAD && (atEnd ? edge === run_.length - 1 : edge === 0) ? [...own, ...beyond(run, atEnd).slice(0, LOOKAHEAD - own.length)] : own
        if (onward.length === 0) continue
        let [ox, oy] = origin.ux === 0 && origin.uy === 0 ? [nx, ny] : [-origin.uy, origin.ux]
        if (ox * nx + oy * ny < 0) [ox, oy] = [-ox, -oy]
        sides.push(onward.reduce((total, point) => total + (point.x - origin.x) * ox + (point.y - origin.y) * oy, 0) / onward.length)
      }
      leaving.set(line, [...(leaving.get(line) ?? []), sides.reduce((total, side) => total + side, 0)])
    }
    const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length
    const order = lines.map((line) => ({ line, real: mean(really.get(line) ?? [0]), leave: mean(leaving.get(line) ?? [0]) }))
    order.sort((a, b) => a.real - b.real)
    const tracks: (typeof order)[] = []
    for (const item of order) {
      const last = tracks.at(-1)
      if (last && item.real - last[last.length - 1].real < SAME_TRACK) last.push(item)
      else tracks.push([item])
    }
    const rank = new Map(tracks.flatMap((track) => track.sort((a, b) => a.leave - b.leave || a.line - b.line)).map((item, at) => [item.line, at]))
    for (const id of ids) {
      const { run, from, to } = pieces[id]
      for (let k = from; k <= to; k++) {
        const index = indices[run][k]
        let strength = 1
        for (const { distance } of near[index].values()) strength = Math.min(strength, pull(distance))
        const offset = strength * (laneOffset(rank.get(lineOf[run])!, lines.length) - delta.get(index)!)
        // Offsets are to the right of the run's own direction, so a run drawn against the corridor's flips.
        profiles[run][k] = (samples[index].ux * dx + samples[index].uy * dy >= 0 ? offset : -offset) + 0
      }
    }
  }
  return profiles
}
