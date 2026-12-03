import { describe, expect, it } from 'vitest'
import { RouteLoader } from '@/core/data/route-loader'
import { MemoryStore } from '@/core/data/store'

const API = 'https://osm.test'
const FULL = JSON.stringify({
  elements: [
    { type: 'node', id: 1, lat: -22.9, lon: -43.19 },
    { type: 'node', id: 2, lat: -22.91, lon: -43.18 },
    { type: 'way', id: 10, nodes: [1, 2] },
    { type: 'relation', id: 7, members: [{ type: 'way', ref: 10, role: '' }], tags: { route: 'subway', ref: '1' } },
  ],
})

describe('reloadLine', () => {
  it('fetches the line from the OSM API alone, even when the API fails', async () => {
    const calls: string[] = []
    const fetchFn = async (url: string): Promise<Response> => {
      calls.push(url)
      if (url.includes('/relation/7/full.json')) return new Response('nope', { status: 404 })
      return new Response(FULL)
    }
    const loader = new RouteLoader(API, {
      fetchFn,
      store: new MemoryStore(50),
      storage: undefined,
      sleep: async () => {},
      now: () => 0,
      overpassUrls: ['https://mirror.test/api/interpreter'],
    })
    const routes = await loader.reloadLine([7], undefined, new AbortController().signal)
    expect(routes).toEqual([])
    expect(calls.every((url) => url.startsWith(API))).toBe(true)
  })
})
