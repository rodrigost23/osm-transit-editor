import { describe, expect, it } from 'vitest'
import { isColourKey, joinTags, missingRequired, splitTags } from '@/core/osm/route-fields'

describe('route fields', () => {
  it('splits standard fields from the other tags and joins them back', () => {
    const tags = { type: 'route', route: 'subway', ref: '1', colour: '#00a651', 'name:pt': 'Linha 1', fee: 'yes' }
    const { fields, extra } = splitTags(tags)
    expect(fields.route).toBe('subway')
    expect(fields.from).toBe('')
    expect(extra).toEqual([
      { key: 'fee', value: 'yes' },
      { key: 'name:pt', value: 'Linha 1' },
    ])
    expect(Object.fromEntries(joinTags(fields, extra).map((entry) => [entry.key, entry.value]))).toEqual(tags)
  })

  it('leaves out empty fields, so clearing a field removes the tag', () => {
    const { fields } = splitTags({ type: 'route', route: 'bus', ref: '5' })
    expect(joinTags({ ...fields, ref: ' ' }, []).map((entry) => entry.key)).toEqual(['type', 'route'])
  })

  it('names the required tags that are empty', () => {
    expect(missingRequired(splitTags({ type: 'route' }).fields)).toEqual([
      'The required tag "route" is empty.',
      'The required tag "ref" is empty.',
    ])
    expect(missingRequired(splitTags({ type: 'route', route: 'bus', ref: '5' }).fields)).toEqual([])
  })

  it('knows the colour tags', () => {
    expect(isColourKey('colour')).toBe(true)
    expect(isColourKey('colour:infill')).toBe(true)
    expect(isColourKey('name')).toBe(false)
  })
})
