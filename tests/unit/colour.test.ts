import { describe, expect, it } from 'vitest'
import { badgeInk, casingColour, needsEdge } from '@/ui/colour'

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
  it('frames light lines in ink and dark lines in white', () => {
    expect(casingColour('#F2C300')).toBe('#1B2430')
    expect(casingColour('#FFEB3B')).toBe('#1B2430')
    expect(casingColour('#0B6E8E')).toBe('#FFFFFF')
  })
})
