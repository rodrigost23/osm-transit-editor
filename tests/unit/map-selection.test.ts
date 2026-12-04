import { describe, expect, it } from 'vitest'
import { formatHash, parseHash, parseSelection } from '@/core/map/position'
import { cameraPadding, NO_PADDING, PANEL_CLEARANCE } from '@/core/map/padding'

describe('selection in the hash', () => {
  it('reads a line and an object next to the position', () => {
    const hash = '#map=13.00/-22.90350/-43.18000&line=r1234&obj=n5678'
    expect(parseSelection(hash)).toEqual({ line: 1234, object: 'n5678' })
    expect(parseHash(hash)).toEqual({ zoom: 13, lat: -22.9035, lon: -43.18 })
  })

  it('reads a relation or way object, ignores malformed ids and opens old station links as objects', () => {
    expect(parseSelection('#map=3/1/2&obj=r99')).toEqual({ line: null, object: 'r99' })
    expect(parseSelection('#obj=x1&line=12')).toEqual({ line: null, object: null })
    expect(parseSelection('#line=rabc&obj=n')).toEqual({ line: null, object: null })
    expect(parseSelection('#line=r7&station=w9')).toEqual({ line: 7, object: 'w9' })
    expect(parseSelection('')).toEqual({ line: null, object: null })
  })

  it('still reads the position when the selection is missing or malformed', () => {
    expect(parseHash('#map=3/10/20&line=zzz')).toEqual({ zoom: 3, lat: 10, lon: 20 })
    expect(parseHash('#line=r1')).toBeNull()
  })

  it('writes the position with the selection, leaving out what is not selected', () => {
    const view = { zoom: 12.345, lat: -22.90349999, lon: -43.1800012 }
    expect(formatHash(view)).toBe('#map=12.35/-22.90350/-43.18000')
    expect(formatHash(view, { line: 77, object: null })).toBe('#map=12.35/-22.90350/-43.18000&line=r77')
    expect(formatHash({ zoom: 14, lat: 1, lon: 2 }, { line: 5, object: 'n61' })).toBe('#map=14.00/1.00000/2.00000&line=r5&obj=n61')
  })

  it('round trips a selection through the hash', () => {
    const hash = formatHash({ zoom: 14, lat: 1, lon: 2 }, { line: 5, object: 'w6' })
    expect(parseSelection(hash)).toEqual({ line: 5, object: 'w6' })
  })
})

describe('camera padding', () => {
  it('clears the panel on the left on wide screens', () => {
    expect(cameraPadding(1280)).toEqual({ top: 16, bottom: 16, left: PANEL_CLEARANCE, right: 16 })
    expect(cameraPadding(768).left).toBe(PANEL_CLEARANCE)
  })

  it('uses a plain margin on narrow screens, where the panel covers the map', () => {
    expect(cameraPadding(767).left).toBe(16)
    expect(cameraPadding(375).left).toBe(16)
  })

  it('has no padding for a restore', () => {
    expect(NO_PADDING).toEqual({ top: 0, bottom: 0, left: 0, right: 0 })
  })
})
