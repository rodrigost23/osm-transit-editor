import { describe, expect, it } from 'vitest'
import { changesetXml, escapeXml, osmChangeXml } from '@/core/osm/xml'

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

describe('osmChangeXml', () => {
  it('modifies each relation with its members in order, its version and the changeset', () => {
    const xml = osmChangeXml(
      [
        {
          type: 'relation',
          id: 42,
          version: 7,
          changeset: 99,
          members: [
            { type: 'way', ref: 3, role: '' },
            { type: 'node', ref: 1, role: 'stop' },
          ],
          tags: { name: 'Linha "1"' },
        },
        { type: 'relation', id: 43, version: 2, changeset: 99, members: [], tags: { ref: '2' } },
      ],
      'OSM Transit Editor/0.1.0',
    )
    expect(xml).toContain('<osmChange version="0.6" generator="OSM Transit Editor/0.1.0">')
    expect(xml).toContain('<modify>')
    expect(xml).toContain('<relation id="42" version="7" changeset="99">')
    expect(xml).toContain('<relation id="43" version="2" changeset="99">')
    expect(xml.indexOf('ref="3"')).toBeLessThan(xml.indexOf('ref="1"'))
    expect(xml).toContain('<member type="node" ref="1" role="stop"/>')
    expect(xml).toContain('<tag k="name" v="Linha &quot;1&quot;"/>')
  })

  it('writes a way with its nodes and a node with its position', () => {
    const xml = osmChangeXml(
      [
        { type: 'way', id: 5, version: 3, changeset: 99, nodes: [1, 2], tags: { railway: 'subway' } },
        { type: 'node', id: 1, version: 1, changeset: 99, lat: -22.9, lon: -43.2, tags: {} },
      ],
      'Editor',
    )
    expect(xml).toContain('<way id="5" version="3" changeset="99">')
    expect(xml).toContain('<nd ref="1"/>')
    expect(xml).toContain('<node id="1" version="1" changeset="99" lat="-22.9" lon="-43.2"/>')
  })
})
