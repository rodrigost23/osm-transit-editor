import { describe, expect, it } from 'vitest'
import { formatHash, parseHash, parseSelection } from '@/core/map/position'
import { cameraPadding, NO_PADDING, PANEL_CLEARANCE } from '@/core/map/padding'

describe('selection in the hash', () => {
  it('reads a line and a station next to the position', () => {
    const hash = '#map=13.00/-22.90350/-43.18000&line=r1234&station=n5678'
    expect(parseSelection(hash)).toEqual({ line: 1234, station: 'n5678', object: null })
    expect(parseHash(hash)).toEqual({ zoom: 13, lat: -22.9035, lon: -43.18 })
  })

  it('reads a way station and ignores malformed ids', () => {
    expect(parseSelection('#map=3/1/2&station=w99')).toEqual({ line: null, station: 'w99', object: null })
    expect(parseSelection('#line=12&station=x9')).toEqual({ line: null, station: null, object: null })
    expect(parseSelection('#line=rabc&station=n')).toEqual({ line: null, station: null, object: null })
    expect(parseSelection('')).toEqual({ line: null, station: null, object: null })
  })

  it('still reads the position when the selection is missing or malformed', () => {
    expect(parseHash('#map=3/10/20&line=zzz')).toEqual({ zoom: 3, lat: 10, lon: 20 })
    expect(parseHash('#line=r1')).toBeNull()
  })

  it('writes the position with the selection, leaving out what is not selected', () => {
    const view = { zoom: 12.345, lat: -22.90349999, lon: -43.1800012 }
    expect(formatHash(view)).toBe('#map=12.35/-22.90350/-43.18000')
    expect(formatHash(view, { line: 77, station: null })).toBe('#map=12.35/-22.90350/-43.18000&line=r77')
    expect(formatHash(view, { line: 77, station: 'n9' })).toBe('#map=12.35/-22.90350/-43.18000&line=r77&station=n9')
  })

  it('reads and writes the selected object next to the station', () => {
    expect(parseSelection('#map=3/1/2&line=r7&station=n9&obj=w42')).toEqual({ line: 7, station: 'n9', object: 'w42' })
    expect(parseSelection('#obj=x1')).toEqual({ line: null, station: null, object: null })
    expect(formatHash({ zoom: 14, lat: 1, lon: 2 }, { line: 5, station: 'n6', object: 'n61' })).toBe('#map=14.00/1.00000/2.00000&line=r5&station=n6&obj=n61')
  })

  it('round trips a selection through the hash', () => {
    const hash = formatHash({ zoom: 14, lat: 1, lon: 2 }, { line: 5, station: 'w6', object: null })
    expect(parseSelection(hash)).toEqual({ line: 5, station: 'w6', object: null })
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
