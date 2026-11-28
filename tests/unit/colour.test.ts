import { describe, expect, it } from 'vitest'
import { badgeInk, casingColour, luminance, needsEdge } from '@/ui/colour'

describe('badgeInk', () => {
  it('uses ink on pale colours and white on dark ones', () => {
    expect(badgeInk('#F2C300')).toBe('#1B2430')
    expect(badgeInk('#0B6E8E')).toBe('#FFFFFF')
  })
})

describe('needsEdge', () => {
  it('flags only very light colours', () => {
    expect(needsEdge('#FFEB3B')).toBe(true)
    expect(needsEdge('#0B6E8E')).toBe(false)
  })
})

describe('casingColour', () => {
  it('is a darker shade of a light line, not black', () => {
    const casing = casingColour('#F2C300')
    expect(casing).not.toBe('#000000')
    expect(luminance(casing)).toBeLessThan(luminance('#F2C300'))
  })

  it('lightens very dark lines so the casing still shows', () => {
    expect(luminance(casingColour('#101418'))).toBeGreaterThan(luminance('#101418'))
  })

  it('returns a 6-digit hex colour for every line', () => {
    for (const colour of ['#F2C300', '#FFEB3B', '#0B6E8E', '#101418', '#FFF']) {
      expect(casingColour(colour)).toMatch(/^#[0-9A-F]{6}$/)
    }
  })
})
