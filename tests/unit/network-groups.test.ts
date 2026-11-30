import { describe, expect, it } from 'vitest'
import type { RouteSource } from '@/core/data/geojson'
import { groupByMode } from '@/core/data/lines'

function route(id: number, tags: Record<string, string>): RouteSource {
  return { id, tags, lines: [], lineKey: '' } as unknown as RouteSource
}

describe('groupByMode', () => {
  it('groups by mode in mode order, then sorts by ref and name inside each mode', () => {
    const groups = groupByMode([
      [route(1, { route: 'train', name: 'B', ref: '2', network: 'CPTM' })],
      [route(2, { route: 'subway', name: 'Linha 2', ref: '2', network: 'MetroRio' })],
      [route(3, { route: 'subway', name: 'Linha 10', ref: '10', network: 'MetroRio' })],
      [route(4, { route: 'subway', name: 'Sem ref' })],
      [route(5, { route: 'subway', name: 'Linha 1', ref: '1', network: 'MetroRio' })],
      [route(6, { route: 'monorail', name: 'Linha 15', ref: '15', network: 'Metro SP' })],
      [route(7, { route: 'train', name: 'A', ref: '1', network: 'CPTM' })],
    ])
    expect(groups.map((group) => group.mode)).toEqual(['subway', 'train', 'monorail'])
    expect(groups[0].lines.map((line) => line[0].id)).toEqual([5, 2, 3, 4])
    expect(groups[1].lines.map((line) => line[0].id)).toEqual([7, 1])
  })
})
