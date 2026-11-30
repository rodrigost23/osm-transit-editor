import { describe, expect, it } from 'vitest'
import { checkTags, diffSize, entriesToTags, MAX_TAG_LENGTH, tagDiff, tagsEqual } from '@/core/osm/tags'

describe('checkTags', () => {
  it('ignores blank rows', () => {
    expect(checkTags([{ key: '', value: '' }])).toEqual({ errors: [], warnings: [] })
  })

  it('warns about an empty key, duplicate keys and spaces', () => {
    const issues = checkTags([
      { key: '', value: 'x' },
      { key: 'name', value: 'A' },
      { key: 'name ', value: 'B' },
      { key: 'ref', value: ' 1' },
    ])
    expect(issues.errors).toEqual([])
    expect(issues.warnings).toContain('Row 1 has no key and will not be saved.')
    expect(issues.warnings).toContain('The key "name" appears 2 times. The last value is saved.')
    expect(issues.warnings).toContain('Row 3 has spaces at the start or end, which are removed on save.')
    expect(issues.warnings).toContain('Row 4 has spaces at the start or end, which are removed on save.')
  })

  it('blocks keys and values longer than the OSM limit', () => {
    const long = 'x'.repeat(MAX_TAG_LENGTH + 1)
    const issues = checkTags([
      { key: long, value: 'a' },
      { key: 'k', value: long },
      { key: 'ok', value: 'x'.repeat(MAX_TAG_LENGTH) },
    ])
    expect(issues.errors).toEqual([
      `Row 1: the key is longer than ${MAX_TAG_LENGTH} characters.`,
      `Row 2: the value is longer than ${MAX_TAG_LENGTH} characters.`,
    ])
  })
})

describe('entriesToTags', () => {
  it('trims keys and values, drops blank keys and keeps the last repeated key', () => {
    expect(
      entriesToTags([
        { key: ' name ', value: ' Linha 1 ' },
        { key: '', value: 'lost' },
        { key: 'name', value: 'Linha 2' },
      ]),
    ).toEqual({ name: 'Linha 2' })
  })
})

describe('tagDiff', () => {
  it('lists added, changed and removed tags sorted by key', () => {
    const before = { name: 'A', ref: '1', colour: 'red' }
    const after = { name: 'B', ref: '1', operator: 'Metro', network: 'Rio' }
    expect(tagDiff(before, after)).toEqual({
      added: [
        { key: 'network', value: 'Rio' },
        { key: 'operator', value: 'Metro' },
      ],
      changed: [{ key: 'name', from: 'A', to: 'B' }],
      removed: [{ key: 'colour', value: 'red' }],
    })
    expect(diffSize(tagDiff(before, after))).toBe(4)
  })

  it('is empty for equal tags', () => {
    expect(tagsEqual({ a: '1' }, { a: '1' })).toBe(true)
    expect(tagsEqual({ a: '1' }, { a: '2' })).toBe(false)
  })
})
