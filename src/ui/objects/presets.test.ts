import { describe, expect, it } from 'vitest'
import { fieldRows, fieldValue, presetOf, PRESETS } from './presets'

describe('presetOf', () => {
  it('recognises a stop position, a platform and an entrance from their tags', () => {
    expect(presetOf({ public_transport: 'stop_position', bus: 'yes' })?.kind).toBe('stop')
    expect(presetOf({ highway: 'bus_stop' })?.kind).toBe('stop')
    expect(presetOf({ public_transport: 'platform' })?.kind).toBe('platform')
    expect(presetOf({ railway: 'platform' })?.kind).toBe('platform')
    expect(presetOf({ railway: 'subway_entrance', ref: '2' })?.kind).toBe('entrance')
    expect(presetOf({ entrance: 'main' })?.kind).toBe('entrance')
  })

  it('returns null for an object no preset recognises', () => {
    expect(presetOf({ highway: 'footway' })).toBeNull()
    expect(presetOf({})).toBeNull()
  })
})

describe('fieldValue', () => {
  it('translates known codes and shows other values as written', () => {
    const wheelchair = PRESETS.stop.fields.find((field) => field.key === 'wheelchair')!
    expect(fieldValue(wheelchair, 'yes')).toBe('Yes')
    expect(fieldValue(wheelchair, 'limited')).toBe('Limited')
    expect(fieldValue(wheelchair, 'maybe')).toBe('maybe')
  })

  it('translates the entrance kinds', () => {
    const use = PRESETS.entrance.fields.find((field) => field.key === 'entrance')!
    expect(fieldValue(use, 'main')).toBe('Main entrance')
    expect(fieldValue(use, 'exit')).toBe('Exit only')
  })
})

describe('fieldRows', () => {
  it('keeps every field of the preset, with unset ones empty', () => {
    const rows = fieldRows({ name: 'Central', wheelchair: 'yes' }, PRESETS.platform)
    expect(rows.map((row) => row.key)).toContain('layer')
    expect(rows.find((row) => row.key === 'name')?.text).toBe('Central')
    expect(rows.find((row) => row.key === 'wheelchair')?.text).toBe('Yes')
    expect(rows.find((row) => row.key === 'layer')?.raw).toBeUndefined()
  })
})
