import { describe, expect, it } from 'vitest'
import { RouteLoader } from '@/core/data/route-loader'
import { MemoryStore } from '@/core/data/store'

const API = 'https://osm.test'

/** A route whose route_master was renamed on the server: the master's ref changes between two fetches. */
function server(masterRef: () => string) {
  const fetchFn = async (url: string): Promise<Response> => {
    if (url.endsWith('/relation/7/full.json')) {
      return new Response(JSON.stringify({ elements: [{ type: 'relation', id: 7, tags: { route: 'tram', ref: 'Paula Mattos' }, members: [] }] }), { status: 200 })
    }
    if (url.endsWith('/relation/7/relations.json')) {
      const master = { type: 'relation', id: 19704295, tags: { type: 'route_master', ref: masterRef() }, members: [{ type: 'relation', ref: 7, role: '' }] }
      return new Response(JSON.stringify({ elements: [master] }), { status: 200 })
    }
    return new Response('{"elements":[]}', { status: 404 })
  }
  return fetchFn
}

const signal = () => new AbortController().signal

describe('route_master freshness', () => {
  it('shows the master tags from the server on a second fetch, not the copy saved the first time', async () => {
    let masterRef = '2'
    const loader = new RouteLoader(API, {
      fetchFn: server(() => masterRef),
      store: new MemoryStore(100_000),
      storage: undefined,
      now: () => 0,
      sleep: async () => undefined,
      overpassUrls: [],
    })
    expect((await loader.route(7, signal())).master?.tags.ref).toBe('2')

    // The master is renamed on OpenStreetMap, as in a route edited by its owner.
    masterRef = 'Paula Mattos'
    expect((await loader.route(7, signal())).master?.tags.ref).toBe('Paula Mattos')
  })
})
