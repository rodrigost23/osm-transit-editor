import { SAMPLE_STEP, fromPixels, toPixels } from './parallel'

/** How far, in screen pixels, a line takes to move from one lane to another. */
export const RAMP_LENGTH = 36
/** Offsets are rounded to a multiple of this, in screen pixels, so one part of a line has one value. */
export const OFFSET_STEP = 0.5

/** A part of a line, drawn at one offset from its geometry. */
export interface LanePart {
  coordinates: [number, number][]
  offset: number
}

/**
 * The offsets smoothed so a line moves between lanes along a ramp of about RAMP_LENGTH pixels instead of
 * jumping. `before` and `after` stand for what lies past the ends: the lane the neighbouring piece of the line
 * is in, so two pieces meeting end in about the same offset.
 */
export function smoothOffsets(offsets: readonly number[], before: number, after: number): number[] {
  const half = Math.max(1, Math.round(RAMP_LENGTH / 2 / SAMPLE_STEP))
  const padded = [...Array<number>(half).fill(before), ...offsets, ...Array<number>(half).fill(after)]
  return offsets.map((_, at) => {
    let sum = 0
    for (let k = at; k <= at + 2 * half; k++) sum += padded[k]
    return sum / (2 * half + 1)
  })
}

/** The piece of a line between two distances, in screen pixels, from its start. */
function slice(points: readonly [number, number][], cumulative: readonly number[], from: number, to: number): [number, number][] {
  const at = (distance: number): [number, number] => {
    let index = 1
    while (index < cumulative.length - 1 && cumulative[index] < distance) index++
    const span = cumulative[index] - cumulative[index - 1]
    const t = span === 0 ? 0 : Math.min(1, Math.max(0, (distance - cumulative[index - 1]) / span))
    const [ax, ay] = points[index - 1]
    const [bx, by] = points[index]
    return [ax + (bx - ax) * t, ay + (by - ay) * t]
  }
  const result: [number, number][] = [at(from)]
  for (let index = 0; index < points.length; index++) {
    if (cumulative[index] > from && cumulative[index] < to) result.push(points[index])
  }
  result.push(at(to))
  return result
}

/**
 * A line piece cut into parts, each at one offset: the offsets sampled evenly along the piece, rounded to
 * OFFSET_STEP, with neighbouring samples of the same value drawn as one part. The parts are joined end to end.
 */
export function profileParts(coordinates: [number, number][], zoom: number, offsets: readonly number[]): LanePart[] {
  const rounded = offsets.map((offset) => Math.round(offset / OFFSET_STEP) * OFFSET_STEP + 0)
  if (rounded.every((offset) => offset === rounded[0])) return [{ coordinates, offset: rounded[0] }]
  const pixels = coordinates.map((point) => toPixels(point, zoom))
  const cumulative = [0]
  for (let index = 1; index < pixels.length; index++) {
    cumulative.push(cumulative[index - 1] + Math.hypot(pixels[index][0] - pixels[index - 1][0], pixels[index][1] - pixels[index - 1][1]))
  }
  const total = cumulative[cumulative.length - 1]
  const at = (sample: number) => (total * sample) / (offsets.length - 1)
  const parts: LanePart[] = []
  let start = 0
  for (let sample = 1; sample <= rounded.length; sample++) {
    if (sample < rounded.length && rounded[sample] === rounded[start]) continue
    const from = start === 0 ? 0 : (at(start - 1) + at(start)) / 2
    const to = sample === rounded.length ? total : (at(sample - 1) + at(sample)) / 2
    if (to > from) parts.push({ coordinates: slice(coordinates, cumulative, from, to), offset: rounded[start] })
    start = sample
  }
  return parts
}

/**
 * A line moved sideways by its offsets: the offsets are spread evenly along it, as the samples of laneProfiles
 * are, and each sample moves to the right of the line's direction there. The result is one continuous line.
 * A line with no offset is returned as it is, unless it is asked to be resampled to one point for each offset.
 */
export function offsetCoordinates(coordinates: [number, number][], zoom: number, offsets: readonly number[], resample = false): [number, number][] {
  if (!resample && offsets.every((offset) => Math.abs(offset) < 1e-6)) return coordinates
  const points = coordinates.map((point) => toPixels(point, zoom))
  const cumulative = [0]
  for (let at = 1; at < points.length; at++) {
    cumulative.push(cumulative[at - 1] + Math.hypot(points[at][0] - points[at - 1][0], points[at][1] - points[at - 1][1]))
  }
  const total = cumulative[cumulative.length - 1]
  const result: [number, number][] = []
  let segment = 1
  offsets.forEach((offset, k) => {
    const distance = (total * k) / (offsets.length - 1)
    while (segment < points.length - 1 && cumulative[segment] < distance) segment++
    const [ax, ay] = points[segment - 1]
    const [bx, by] = points[segment]
    const length = cumulative[segment] - cumulative[segment - 1]
    const t = length === 0 ? 0 : (distance - cumulative[segment - 1]) / length
    const [ux, uy] = length === 0 ? [0, 0] : [(bx - ax) / length, (by - ay) / length]
    result.push(fromPixels([ax + (bx - ax) * t - uy * offset, ay + (by - ay) * t + ux * offset], zoom))
  })
  return result
}
