import { describe, expect, it } from 'vitest'
import { BAND_LENGTH, SHARED_LINE_WIDTH, stripeColourIndex } from '@/ui/map/stripe-image'

// Image pixels: 2 per CSS pixel, as the stripe tile is generated.
const band = BAND_LENGTH * 2
const height = SHARED_LINE_WIDTH * 2
// The shift of the top row, in image pixels: each row moves the boundaries by one share of a band.
const topShift = (0.5 / height) * band

describe('stripeColourIndex', () => {
  it('changes colour at each band boundary, in order, across the top row', () => {
    const at = (x: number) => stripeColourIndex(x, 0, height, band, 3)
    // The first boundary sits one top shift before a band length, then one band later each time.
    const edge = band - topShift
    expect(at(edge - 1)).toBe(0)
    expect(at(edge)).toBe(1)
    expect(at(edge + band)).toBe(2)
    expect(at(edge + 2 * band)).toBe(0)
  })

  it('moves each boundary by a whole band across the line width, so the stripes are diagonal', () => {
    const colourAt = (x: number, y: number) => stripeColourIndex(x, y, height, band, 2)
    // A column in the first half of a band: before the boundary at the top, after it at the bottom.
    const column = band / 2 - 1
    expect(colourAt(column, 0)).toBe(0)
    expect(colourAt(column, height - 1)).toBe(1)
  })

  it('wraps seamlessly across the tile width for any number of colours', () => {
    for (const count of [2, 3, 4]) {
      for (let y = 0; y < height; y++) {
        expect(stripeColourIndex(0, y, height, band, count)).toBe(stripeColourIndex(band * count, y, height, band, count))
      }
    }
  })

  it('makes each band BAND_LENGTH CSS pixels along the line', () => {
    expect(band / 2).toBe(BAND_LENGTH)
    expect(height / 2).toBe(SHARED_LINE_WIDTH)
  })
})
