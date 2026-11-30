import { describe, expect, it } from 'vitest'
import { changesetXml, escapeXml, relationXml } from '@/core/osm/xml'

describe('escapeXml', () => {
  it('escapes markup, quotes and line breaks', () => {
    expect(escapeXml(`a & <b> "c" 'd'\n\t`)).toBe('a &amp; &lt;b&gt; &quot;c&quot; &apos;d&apos;&#10;&#9;')
  })
})

describe('changesetXml', () => {
  it('writes the tags sorted and escaped', () => {
    const xml = changesetXml({ prog: 'x', comment: 'Fix <name> & ref' })
    expect(xml).toContain('<osm version="0.6">')
    expect(xml.indexOf('k="comment"')).toBeLessThan(xml.indexOf('k="prog"'))
    expect(xml).toContain('<tag k="comment" v="Fix &lt;name&gt; &amp; ref"/>')
  })
})

describe('relationXml', () => {
  it('keeps members in their order and writes the version and changeset', () => {
    const xml = relationXml(
      {
        id: 42,
        version: 7,
        changeset: 99,
        members: [
          { type: 'way', ref: 3, role: '' },
          { type: 'node', ref: 1, role: 'stop' },
        ],
        tags: { name: 'Linha "1"' },
      },
      'OSM Transit Editor 0.1.0',
    )
    expect(xml).toContain('<osm version="0.6" generator="OSM Transit Editor 0.1.0">')
    expect(xml).toContain('<relation id="42" version="7" changeset="99">')
    expect(xml.indexOf('ref="3"')).toBeLessThan(xml.indexOf('ref="1"'))
    expect(xml).toContain('<member type="node" ref="1" role="stop"/>')
    expect(xml).toContain('<tag k="name" v="Linha &quot;1&quot;"/>')
  })
})
