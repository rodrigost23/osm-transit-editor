import { describe, expect, it } from 'vitest'
import type { RouteSource } from '@/core/data/geojson'
import { groupByNetwork } from '@/core/data/lines'

function route(id: number, tags: Record<string, string>): RouteSource {
  return { id, tags, lines: [], lineKey: '' } as unknown as RouteSource
}

describe('groupByNetwork', () => {
  it('groups by network, orders modes and refs inside each network, and puts unnetworked lines last', () => {
    const groups = groupByNetwork([
      [route(1, { route: 'subway', ref: '2', network: 'MetroRio' })],
      [route(2, { route: 'train', ref: '10', network: 'CPTM' })],
      [route(3, { route: 'subway', ref: '10', network: 'MetroRio' })],
      [route(4, { route: 'subway', ref: '1' })],
      [route(5, { route: 'subway', ref: '1', network: 'MetroRio' })],
      [route(6, { route: 'monorail', ref: '15', operator: 'Metro SP' })],
    ])
    expect(groups.map((group) => group.network)).toEqual(['CPTM', 'Metro SP', 'MetroRio', ''])
    expect(groups[2].lines.map((line) => line[0].id)).toEqual([5, 1, 3])
    expect(groups[3].lines.map((line) => line[0].id)).toEqual([4])
  })
})
