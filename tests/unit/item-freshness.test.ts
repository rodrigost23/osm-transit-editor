import { describe, expect, it } from 'vitest'
import { RouteLoader, type LoaderOptions } from '@/core/data/route-loader'
import { MemoryStore } from '@/core/data/store'
import { tileBox, type BoundingBox } from '@/core/data/tiles'
import { routeElement } from '@/core/data/route'
import { applyEdit, discard, emptyDrafts, pendingChanges } from '@/core/osm/drafts'
import type { OsmRelation } from '@/core/osm/model'
import { uploadEdits, ConflictError } from '@/core/osm/upload'

const API = 'https://osm.test'
const BLUE = { route: 'subway', ref: '1', colour: '#0000ff' }
const CYAN = { route: 'subway', ref: '1', colour: '#005cb9' }
const GREEN = { route: 'subway', ref: '1', colour: '#00aa00' }

const tile = tileBox({ x: 6226, y: 9263, z: 14 })
const TILE: BoundingBox = { south: tile.south + 0.001, north: tile.north - 0.001, west: tile.west + 0.001, east: tile.east - 0.001 }
const signal = () => new AbortController().signal

const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 })

/** The track of route 7: two nodes and one way, shared by the map answer and the relation answer. */
const TRACK = [
  { type: 'node', id: 1, lat: -22.9, lon: -43.19 },
  { type: 'node', id: 2, lat: -22.91, lon: -43.18 },
  { type: 'way', id: 10, nodes: [1, 2] },
]
const members = [{ type: 'way', ref: 10, role: '' }]
/** Route 7 as an upload saved it. */
const saved = (tags: Record<string, string>, version: number): OsmRelation => ({ type: 'relation', id: 7, version, tags, members: [{ type: 'way', ref: 10, role: '' }] })

/**
 * A fake OSM server. `served` is what the read endpoints answer, which may lag behind `current`, the copy
 * an upload is checked against. Reads and the upload are counted, so a test can see what was asked.
 */
function fakeOsm(initial: { tags: Record<string, string>; version: number }) {
  const current = { ...initial }
  const served = { ...initial }
  const uploads: string[] = []
  const fetchFn = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    if (url.includes('/map.json')) return json({ elements: [...TRACK, { type: 'relation', id: 7, members, tags: { route: 'subway', ref: '1' } }] })
    if (url.endsWith('/relation/7/full.json')) {
      return json({ elements: [...TRACK, { type: 'relation', id: 7, members, tags: served.tags, version: served.version }] })
    }
    if (url.endsWith('/relation/7/relations.json')) return json({ elements: [] })
    if (url.endsWith('/relation/7.json')) return json({ elements: [{ type: 'relation', id: 7, members, tags: current.tags, version: current.version }] })
    if (url.endsWith('/changeset/create') && method === 'PUT') return new Response('99', { status: 200 })
    if (url.endsWith('/changeset/99/close')) return new Response('', { status: 200 })
    if (url.endsWith('/changeset/99/upload') && method === 'POST') {
      const body = String(init?.body ?? '')
      uploads.push(body)
      const colour = /k="colour" v="([^"]+)"/.exec(body)?.[1]
      current.version += 1
      current.tags = { ...current.tags, ...(colour ? { colour } : {}) }
      served.version = current.version
      served.tags = { ...current.tags }
      return new Response(`<diffResult><relation old_id="7" new_id="7" new_version="${current.version}"/></diffResult>`, { status: 200 })
    }
    return new Response('not found', { status: 404 })
  }
  return { fetchFn, current, served, uploads }
}

function loaderFor(fetchFn: LoaderOptions['fetchFn'], store: MemoryStore): RouteLoader {
  return new RouteLoader(API, { fetchFn, store, storage: undefined, now: () => 0, sleep: async () => undefined, overpassUrls: [] })
}

const colourOf = (route: { tags: Record<string, string> } | undefined) => route?.tags.colour

describe('a route after an upload', () => {
  it('keeps the uploaded tags when a later copy from the server is older', async () => {
    const osm = fakeOsm({ tags: BLUE, version: 1 })
    const loader = loaderFor(osm.fetchFn, new MemoryStore(100))
    expect(colourOf(await loader.fresh(7, signal()))).toBe('#0000ff')

    await loader.saveElements([saved(CYAN, 2)], [7])
    // The API still answers the old copy, as a cache in front of it can.
    expect(colourOf(await loader.route(7, signal()))).toBe('#005cb9')
    expect((await loader.route(7, signal())).version).toBe(2)
  })

  it('uses a copy from the server when it is newer than the upload', async () => {
    const osm = fakeOsm({ tags: BLUE, version: 1 })
    const loader = loaderFor(osm.fetchFn, new MemoryStore(100))
    await loader.saveElements([saved(CYAN, 2)], [7])
    // Someone else changed the route after the upload.
    osm.served.tags = GREEN
    osm.served.version = 3
    expect(colourOf(await loader.fresh(7, signal()))).toBe('#00aa00')
  })

  it('corrects a request that was sent before the upload and answered after it', async () => {
    const osm = fakeOsm({ tags: BLUE, version: 1 })
    const loader = loaderFor(osm.fetchFn, new MemoryStore(100))
    const pending = loader.fresh(7, signal())
    await loader.saveElements([saved(CYAN, 2)], [7])
    expect(colourOf(await pending)).toBe('#005cb9')
  })

  it('shows the uploaded tags after a reload, when the saved copy was updated', async () => {
    const osm = fakeOsm({ tags: BLUE, version: 1 })
    const store = new MemoryStore(100)
    const first = loaderFor(osm.fetchFn, store)
    expect(colourOf((await first.load(TILE, signal())).routes[0])).toBe('#0000ff')

    await first.saveElements([saved(CYAN, 2)], [7])
    // A new page load: a new loader on the same store, and the API still lagging behind.
    osm.served.tags = BLUE
    osm.served.version = 1
    const reloaded = loaderFor(osm.fetchFn, store)
    expect(colourOf((await reloaded.load(TILE, signal())).routes[0])).toBe('#005cb9')
  })

  it('opening an item asks the API again, even when a copy is saved', async () => {
    const osm = fakeOsm({ tags: BLUE, version: 1 })
    const store = new MemoryStore(100)
    const loader = loaderFor(osm.fetchFn, store)
    await loader.load(TILE, signal())
    osm.served.tags = GREEN
    osm.served.version = 2
    osm.current.tags = GREEN
    osm.current.version = 2
    expect(colourOf(await loader.fresh(7, signal()))).toBe('#00aa00')
  })
})

describe('editing the same route again after an upload', () => {
  it('edits, uploads, reloads and edits again without a false conflict', async () => {
    const osm = fakeOsm({ tags: BLUE, version: 1 })
    const store = new MemoryStore(100)

    // First edit: blue to #005cb9, starting from what the editor showed.
    const first = loaderFor(osm.fetchFn, store)
    const shown = await first.fresh(7, signal())
    let drafts = applyEdit(emptyDrafts(), routeElement(shown), { ...routeElement(shown), tags: CYAN }, null, 'VLT Linha 1')
    const [change] = pendingChanges(drafts)
    const outcome = await uploadEdits(API, 'token', {
      edits: [{ base: change.base, element: change.element }],
      comment: 'colour',
      source: '',
      createdBy: 'test',
      host: '',
    }, osm.fetchFn)
    expect(outcome.versions.r7).toBe(2)
    await first.saveElements(outcome.saved, [7])
    drafts = discard(drafts, 'r7')

    // The page is reloaded while the API still answers the old copy.
    osm.served.tags = BLUE
    osm.served.version = 1
    const reloaded = loaderFor(osm.fetchFn, store)
    const afterReload = (await reloaded.load(TILE, signal())).routes[0]
    expect(colourOf(afterReload)).toBe('#005cb9')

    // Second edit: to green, starting from the colour now shown. The upload must not report a conflict.
    drafts = applyEdit(drafts, routeElement(afterReload), { ...routeElement(afterReload), tags: GREEN }, null, 'VLT Linha 1')
    const [second] = pendingChanges(drafts)
    expect(second.base.tags.colour).toBe('#005cb9')
    await expect(
      uploadEdits(API, 'token', { edits: [{ base: second.base, element: second.element }], comment: 'colour again', source: '', createdBy: 'test', host: '' }, osm.fetchFn),
    ).resolves.toMatchObject({ versions: { r7: 3 } })
    expect(osm.uploads[1]).toContain('v="#00aa00"')
  })

  it('still reports a conflict when the server changed after the edit started', async () => {
    const osm = fakeOsm({ tags: BLUE, version: 1 })
    const loader = loaderFor(osm.fetchFn, new MemoryStore(100))
    const shown = await loader.fresh(7, signal())
    const drafts = applyEdit(emptyDrafts(), routeElement(shown), { ...routeElement(shown), tags: CYAN }, null, 'VLT Linha 1')
    const [change] = pendingChanges(drafts)
    // Someone else set the colour on the server meanwhile.
    osm.current.tags = GREEN
    osm.current.version = 2
    await expect(
      uploadEdits(API, 'token', { edits: [{ base: change.base, element: change.element }], comment: 'x', source: '', createdBy: 'test', host: '' }, osm.fetchFn),
    ).rejects.toBeInstanceOf(ConflictError)
  })
})
