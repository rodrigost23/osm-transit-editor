import { describe, expect, it } from 'vitest'
import { parseOsmJson } from '@/core/osm/osm-json'

const SAMPLE = JSON.stringify({
  version: '0.6',
  elements: [
    { type: 'node', id: 1, lat: -22.9, lon: -43.19 },
    { type: 'node', id: 2, lat: -22.91, lon: -43.18, tags: { railway: 'station' } },
    { type: 'way', id: 10, nodes: [1, 2], tags: { highway: 'service' } },
    {
      type: 'relation',
      id: 7,
      members: [
        { type: 'way', ref: 10, role: '' },
        { type: 'node', ref: 2, role: 'stop' },
      ],
      tags: { route: 'subway', name: 'Metrô Linha 1' },
    },
    { id: 99 },
  ],
})

describe('parseOsmJson', () => {
  const data = parseOsmJson(SAMPLE)

  it('reads nodes, ways and relations by id', () => {
    expect(data.nodes.get(1)).toEqual({ type: 'node', id: 1, lat: -22.9, lon: -43.19, tags: {} })
    expect(data.ways.get(10)).toEqual({ type: 'way', id: 10, nodes: [1, 2], tags: { highway: 'service' } })
    expect(data.relations.get(7)).toEqual({
      type: 'relation',
      id: 7,
      tags: { route: 'subway', name: 'Metrô Linha 1' },
      members: [
        { type: 'way', ref: 10, role: '' },
        { type: 'node', ref: 2, role: 'stop' },
      ],
    })
  })

  it('leaves out elements without an id and nodes without tags', () => {
    expect(data.relations.size).toBe(1)
    expect(data.ways.size).toBe(1)
    expect(data.nodes.get(2)).toEqual({ type: 'node', id: 2, lat: -22.91, lon: -43.18, tags: { railway: 'station' } })
  })

  it('rejects a response without an elements list', () => {
    expect(() => parseOsmJson('{"version":"0.6"}')).toThrow('no elements list')
  })

  it('defaults missing tags, nodes and member roles', () => {
    const data = parseOsmJson(
      JSON.stringify({
        elements: [
          { type: 'way', id: 1 },
          { type: 'relation', id: 2, members: [{ type: 'way', ref: 1 }] },
          { type: 'relation', id: 3 },
        ],
      }),
    )
    expect(data.ways.get(1)).toEqual({ type: 'way', id: 1, nodes: [], tags: {} })
    expect(data.relations.get(2)).toEqual({ type: 'relation', id: 2, tags: {}, members: [{ type: 'way', ref: 1, role: '' }] })
    expect(data.relations.get(3)).toEqual({ type: 'relation', id: 3, tags: {}, members: [] })
  })
})

describe('parseOsmJson keeps what editing needs', () => {
  it('keeps versions and relation members of every type', () => {
    const data = parseOsmJson(
      JSON.stringify({
        elements: [
          { type: 'node', id: 1, version: 4, lat: 1, lon: 2 },
          { type: 'relation', id: 9, version: 2, members: [{ type: 'relation', ref: 7, role: '' }, { type: 'area', ref: 1, role: '' }] },
        ],
      }),
    )
    expect(data.nodes.get(1)?.version).toBe(4)
    expect(data.relations.get(9)).toEqual({ type: 'relation', id: 9, version: 2, tags: {}, members: [{ type: 'relation', ref: 7, role: '' }] })
  })
})
