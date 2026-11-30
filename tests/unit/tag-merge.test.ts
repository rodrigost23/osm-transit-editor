import { describe, expect, it } from 'vitest'
import { mergeFields, resolveTags } from '@/core/osm/merge'

describe('mergeFields', () => {
  it('keeps the side that changed and flags fields that both changed', () => {
    const fields = mergeFields(
      { colour: '#E77405', name: 'Old', network: 'Metrô Rio' },
      { colour: '#D1330A', name: 'Old', network: 'Metrô Rio' },
      { colour: '#B0338A', name: 'New', network: 'Metrô Rio' },
    )
    const kinds = Object.fromEntries(fields.map((field) => [field.key, field.kind]))
    expect(kinds).toEqual({ colour: 'conflict', name: 'theirs', network: 'same' })
  })

  it('marks a field changed only in the edit as mine', () => {
    const fields = mergeFields({ ref: '1' }, { ref: '2' }, { ref: '1' })
    expect(fields[0].kind).toBe('mine')
  })

  it('treats a tag removed on one side as a change', () => {
    const fields = mergeFields({ from: 'A' }, {}, { from: 'A' })
    expect(fields[0]).toMatchObject({ key: 'from', kind: 'mine', mine: undefined })
  })
})

describe('resolveTags', () => {
  it('applies automatic fields and the chosen side of each conflict', () => {
    const fields = mergeFields(
      { colour: '#E77405', name: 'Old' },
      { colour: '#D1330A', name: 'Edited' },
      { colour: '#B0338A', name: 'Old' },
    )
    expect(resolveTags(fields, { colour: 'theirs' })).toEqual({ colour: '#B0338A', name: 'Edited' })
    expect(resolveTags(fields, {})).toEqual({ colour: '#D1330A', name: 'Edited' })
  })

  it('drops a key that no side has', () => {
    const fields = mergeFields({ from: 'A' }, {}, {})
    expect(resolveTags(fields, {})).toEqual({})
  })
})
