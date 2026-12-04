import { describe, expect, it } from 'vitest'
import { pickClick, type ClickHit, type ClickLayers } from '@/core/map/click'

const layers: ClickLayers = {
  entrance: ['entrance'],
  platform: ['platform', 'platform-fill'],
  stop: ['stop', 'label'],
  station: ['station'],
  pill: ['pill'],
  line: ['line', 'overview'],
}
const at: [number, number] = [-43.2, -22.9]
const hit = (layer: string, properties: Record<string, unknown> = {}): ClickHit => ({ layer, properties, at })

describe('pickClick priority', () => {
  it('picks an entrance over a platform, a stop and a line', () => {
    const hits = [hit('line', { relationId: 7 }), hit('stop', { ref: 'n1' }), hit('platform', { ref: 'w2' }), hit('entrance', { ref: 'n3' })]
    expect(pickClick(hits, layers)).toEqual({ type: 'object', key: 'n3' })
  })

  it('picks a platform over a stop and a line', () => {
    expect(pickClick([hit('line', { relationId: 7 }), hit('stop', { ref: 'n1' }), hit('platform-fill', { ref: 'w2' })], layers)).toEqual({ type: 'object', key: 'w2' })
  })

  it('picks a stop over a line, and a stop name like the stop', () => {
    expect(pickClick([hit('line', { relationId: 7 }), hit('stop', { ref: 'n1' })], layers)).toEqual({ type: 'object', key: 'n1' })
    expect(pickClick([hit('label', { ref: 'n5' })], layers)).toEqual({ type: 'object', key: 'n5' })
  })

  it('picks a line when nothing else is hit, and never also an object', () => {
    expect(pickClick([hit('overview', { relationId: 7 })], layers)).toEqual({ type: 'line', id: 7 })
  })

  it('clears everything on empty map', () => {
    expect(pickClick([], layers)).toEqual({ type: 'clear' })
    expect(pickClick([hit('line', {})], layers)).toEqual({ type: 'clear' })
  })

  it('ignores an object feature without a ref', () => {
    expect(pickClick([hit('stop', {}), hit('line', { relationId: 7 })], layers)).toEqual({ type: 'line', id: 7 })
  })
})

describe('zoomed-out stations', () => {
  it('selects the stop_area of a station point or capsule that has one', () => {
    expect(pickClick([hit('station', { ref: 'n1', area: '99' })], layers)).toEqual({ type: 'object', key: 'r99' })
    expect(pickClick([hit('pill', { area: '42' }), hit('line', { relationId: 7 })], layers)).toEqual({ type: 'object', key: 'r42' })
  })

  it('only zooms when the station is a distance cluster without a stop_area', () => {
    expect(pickClick([hit('station', { ref: 'n1' })], layers)).toEqual({ type: 'zoom', at })
    expect(pickClick([hit('pill', {})], layers)).toEqual({ type: 'zoom', at })
  })

  it('does not select the stop of a station point when it has no stop_area', () => {
    expect(pickClick([hit('station', { ref: 'n1', area: '' })], layers).type).toBe('zoom')
    expect(pickClick([hit('station', { ref: 'n1', area: 'x' })], layers).type).toBe('zoom')
  })
})
