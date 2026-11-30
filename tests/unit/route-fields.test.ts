import { describe, expect, it } from 'vitest'
import { isColourKey, joinTags, MASTER_SET, missingRequired, splitTags, withAutoTags } from '@/core/osm/route-fields'

describe('route fields', () => {
  it('splits standard fields from the other tags and joins them back', () => {
    const tags = { route: 'subway', ref: '1', colour: '#00a651', 'name:pt': 'Linha 1', fee: 'yes' }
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
    const { fields } = splitTags({ route: 'bus', ref: '5' })
    expect(joinTags({ ...fields, ref: ' ' }, []).map((entry) => entry.key)).toEqual(['route'])
  })

  it('names the required tags that are empty', () => {
    expect(missingRequired(splitTags({}).fields)).toEqual(['The required tag "route" is empty.', 'The required tag "ref" is empty.'])
    expect(missingRequired(splitTags({ route: 'bus', ref: '5' }).fields)).toEqual([])
  })

  it('hides the automatic tags and adds them on save', () => {
    const { extra } = splitTags({ type: 'route', 'public_transport:version': '2', fee: 'yes' })
    expect(extra).toEqual([{ key: 'fee', value: 'yes' }])
    expect(withAutoTags({ route: 'bus' })).toEqual({ route: 'bus', type: 'route', 'public_transport:version': '2' })
  })

  it('has its own fields and automatic tag for a route master', () => {
    const { fields, extra } = splitTags({ type: 'route_master', route_master: 'subway', ref: '1', colour: '#00a651', from: 'x' }, MASTER_SET)
    expect(fields.route_master).toBe('subway')
    expect(extra).toEqual([{ key: 'from', value: 'x' }])
    expect(missingRequired(splitTags({}, MASTER_SET).fields, MASTER_SET)).toEqual([
      'The required tag "route_master" is empty.',
      'The required tag "ref" is empty.',
    ])
    expect(joinTags(fields, extra, MASTER_SET).map((entry) => entry.key)).toEqual(['route_master', 'ref', 'colour', 'from'])
    expect(withAutoTags({ route_master: 'bus' }, MASTER_SET)).toEqual({ route_master: 'bus', type: 'route_master' })
  })

  it('knows the colour tags', () => {
    expect(isColourKey('colour')).toBe(true)
    expect(isColourKey('colour:infill')).toBe(true)
    expect(isColourKey('name')).toBe(false)
  })
})
