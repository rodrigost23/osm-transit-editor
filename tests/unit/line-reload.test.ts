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
    const { routes, gone } = await loader.reloadLine([7], undefined, new AbortController().signal)
    expect(routes).toEqual([])
    expect(gone).toEqual([7])
    expect(calls.every((url) => url.startsWith(API))).toBe(true)
  })

  it('skips the HTTP cache and keeps no object that left the relation', async () => {
    const inits: (RequestInit | undefined)[] = []
    let full = FULL
    const fetchFn = async (url: string, init?: RequestInit): Promise<Response> => {
      inits.push(init)
      if (url.includes('/relation/7/full.json')) return new Response(full)
      return new Response(JSON.stringify({ elements: [] }))
    }
    const loader = new RouteLoader(API, { fetchFn, store: new MemoryStore(50), storage: undefined, sleep: async () => {}, now: () => 0, overpassUrls: [] })
    await loader.reloadLine([7], undefined, new AbortController().signal)
    full = JSON.stringify({
      elements: [
        { type: 'node', id: 3, lat: -22.9, lon: -43.19 },
        { type: 'node', id: 4, lat: -22.91, lon: -43.18 },
        { type: 'way', id: 11, nodes: [3, 4] },
        { type: 'relation', id: 7, members: [{ type: 'way', ref: 11, role: '' }], tags: { route: 'subway', ref: '1' } },
      ],
    })
    const { routes } = await loader.reloadLine([7], undefined, new AbortController().signal)
    expect(inits.every((init) => init?.cache === 'no-store')).toBe(true)
    expect([...routes[0].raw!.data.ways.keys()]).toEqual([11])
    expect([...routes[0].raw!.data.nodes.keys()].sort()).toEqual([3, 4])
  })
})
