import { describe, expect, it, vi } from 'vitest'
import { RouteLoader } from '@/core/data/route-loader'
import { recordToJson } from '@/core/data/route'
import type { OsmRelation } from '@/core/osm/model'
import { parseOsmJson } from '@/core/osm/osm-json'
import {
  ConflictError,
  changesetLinks,
  changesetTags,
  createChangeset,
  fetchCurrent,
  OsmWriteError,
  uploadEdits,
  type UploadRequest,
} from '@/core/osm/upload'

const API = 'https://api.example.test'
const TOKEN = 'secret-token'

interface Call {
  method: string
  url: string
  body: string | undefined
  auth: string | undefined
}

/** A fetch double: replies with the response for each route and records every call. */
function fakeOsm(replies: Record<string, () => Response>) {
  const calls: Call[] = []
  const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const headers = init?.headers as Record<string, string> | undefined
    calls.push({ method, url, body: typeof init?.body === 'string' ? init.body : undefined, auth: headers?.Authorization })
    const reply = replies[`${method} ${url.replace(API, '')}`]
    if (!reply) return new Response('no route', { status: 599 })
    return reply()
  })
  return { calls, fetchImpl: fetchImpl as unknown as typeof fetch }
}

const relationJson = (version: number, tags: Record<string, string>) =>
  new Response(
    JSON.stringify({
      elements: [
        {
          type: 'relation',
          id: 42,
          version,
          tags,
          members: [
            { type: 'way', ref: 5, role: '' },
            { type: 'node', ref: 1, role: 'stop' },
          ],
        },
      ],
    }),
    { status: 200 },
  )

/** A relation as the editor loaded it. Its members are not what the server has now: only the edited tags are sent. */
const loaded = (id: number, tags: Record<string, string>): OsmRelation => ({ type: 'relation', id, version: 6, tags, members: [] })
const edit = (id: number, base: Record<string, string>, tags: Record<string, string>) => ({ base: loaded(id, base), element: loaded(id, tags) })

const request: UploadRequest = {
  edits: [edit(42, { name: 'A' }, { name: 'B' })],
  comment: 'Rename route',
  source: 'survey',
  createdBy: 'OSM Transit Editor/0.1.0',
  host: 'https://app.test/',
}

const diffResult = '<diffResult><relation old_id="42" new_id="42" new_version="8"/></diffResult>'

describe('uploadEdits', () => {
  it('opens, uploads the fresh relation in one diff with the changeset, and closes the changeset', async () => {
    const { calls, fetchImpl } = fakeOsm({
      'PUT /api/0.6/changeset/create': () => new Response('555\n'),
      'GET /api/0.6/relation/42.json': () => relationJson(7, { name: 'A' }),
      'POST /api/0.6/changeset/555/upload': () => new Response(diffResult),
      'PUT /api/0.6/changeset/555/close': () => new Response(''),
    })

    const result = await uploadEdits(API, TOKEN, request, fetchImpl)

    expect(result).toMatchObject({ changesetId: 555, versions: { r42: 8 }, closeFailed: false })
    expect(result.saved).toEqual([
      {
        type: 'relation',
        id: 42,
        version: 8,
        tags: { name: 'B' },
        members: [
          { type: 'way', ref: 5, role: '' },
          { type: 'node', ref: 1, role: 'stop' },
        ],
      },
    ])
    expect(calls.map((call) => `${call.method} ${call.url.replace(API, '')}`)).toEqual([
      'PUT /api/0.6/changeset/create',
      'GET /api/0.6/relation/42.json',
      'POST /api/0.6/changeset/555/upload',
      'PUT /api/0.6/changeset/555/close',
    ])
    expect(calls.every((call) => call.auth === `Bearer ${TOKEN}`)).toBe(true)
    expect(calls[0].body).toContain('<tag k="comment" v="Rename route"/>')
    expect(calls[0].body).toContain('<tag k="created_by" v="OSM Transit Editor/0.1.0"/>')
    expect(calls[0].body).toContain('<tag k="host" v="https://app.test/"/>')
    expect(calls[0].body).toContain('<tag k="source" v="survey"/>')
    const body = calls[2].body ?? ''
    expect(body).toContain('<relation id="42" version="7" changeset="555">')
    expect(body).toContain('<member type="way" ref="5" role=""/>')
    expect(body).toContain('<tag k="name" v="B"/>')
  })

  it('saves several relations in one changeset', async () => {
    const { calls, fetchImpl } = fakeOsm({
      'PUT /api/0.6/changeset/create': () => new Response('555'),
      'GET /api/0.6/relation/42.json': () => relationJson(7, { name: 'A' }),
      'GET /api/0.6/relation/43.json': () =>
        new Response(JSON.stringify({ elements: [{ type: 'relation', id: 43, version: 2, tags: { ref: '1' }, members: [] }] })),
      'POST /api/0.6/changeset/555/upload': () =>
        new Response('<diffResult><relation old_id="42" new_id="42" new_version="8"/><relation old_id="43" new_id="43" new_version="3"/></diffResult>'),
      'PUT /api/0.6/changeset/555/close': () => new Response(''),
    })
    const two: UploadRequest = {
      ...request,
      edits: [...request.edits, edit(43, { ref: '1' }, { ref: '2' })],
    }

    const result = await uploadEdits(API, TOKEN, two, fetchImpl)

    expect(result.versions).toEqual({ r42: 8, r43: 3 })
    expect(calls.filter((call) => call.url.endsWith('/upload'))).toHaveLength(1)
  })

  it('refuses when the server tags changed since the editor loaded, and still closes the changeset', async () => {
    const { calls, fetchImpl } = fakeOsm({
      'PUT /api/0.6/changeset/create': () => new Response('555'),
      'GET /api/0.6/relation/42.json': () => relationJson(9, { name: 'Other' }),
      'PUT /api/0.6/changeset/555/close': () => new Response(''),
    })

    const failure = await uploadEdits(API, TOKEN, request, fetchImpl).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(ConflictError)
    expect((failure as ConflictError).details).toMatchObject({ key: 'r42', fields: ['tags'], server: { version: 9, tags: { name: 'Other' } } })
    expect(calls.some((call) => call.url.endsWith('/upload'))).toBe(false)
    expect(calls.at(-1)?.url).toContain('/changeset/555/close')
  })

  it('maps a 409 from the upload to a conflict and closes the changeset', async () => {
    const { calls, fetchImpl } = fakeOsm({
      'PUT /api/0.6/changeset/create': () => new Response('555'),
      'GET /api/0.6/relation/42.json': () => relationJson(7, { name: 'A' }),
      'POST /api/0.6/changeset/555/upload': () => new Response('Version mismatch', { status: 409 }),
      'PUT /api/0.6/changeset/555/close': () => new Response(''),
    })

    const failure = await uploadEdits(API, TOKEN, request, fetchImpl).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(ConflictError)
    expect(calls.at(-1)?.url).toContain('/changeset/555/close')
  })

  it('closes the changeset after an unexpected error and reports the server message', async () => {
    const { calls, fetchImpl } = fakeOsm({
      'PUT /api/0.6/changeset/create': () => new Response('555'),
      'GET /api/0.6/relation/42.json': () => relationJson(7, { name: 'A' }),
      'POST /api/0.6/changeset/555/upload': () => new Response('<osm>bad tag</osm>', { status: 400 }),
      'PUT /api/0.6/changeset/555/close': () => new Response(''),
    })

    const failure = await uploadEdits(API, TOKEN, request, fetchImpl).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(OsmWriteError)
    expect((failure as OsmWriteError).status).toBe(400)
    expect((failure as OsmWriteError).message).toContain('bad tag')
    expect(calls.at(-1)?.url).toContain('/changeset/555/close')
  })

  it('fails when OpenStreetMap does not confirm a relation', async () => {
    const { fetchImpl } = fakeOsm({
      'PUT /api/0.6/changeset/create': () => new Response('555'),
      'GET /api/0.6/relation/42.json': () => relationJson(7, { name: 'A' }),
      'POST /api/0.6/changeset/555/upload': () => new Response('<diffResult/>'),
      'PUT /api/0.6/changeset/555/close': () => new Response(''),
    })
    await expect(uploadEdits(API, TOKEN, request, fetchImpl)).rejects.toThrow('did not confirm relation 42')
  })

  it('reports a changeset that could not be closed after a saved change', async () => {
    const { fetchImpl } = fakeOsm({
      'PUT /api/0.6/changeset/create': () => new Response('555'),
      'GET /api/0.6/relation/42.json': () => relationJson(7, { name: 'A' }),
      'POST /api/0.6/changeset/555/upload': () => new Response(diffResult),
      'PUT /api/0.6/changeset/555/close': () => new Response('', { status: 500 }),
    })

    await expect(uploadEdits(API, TOKEN, request, fetchImpl)).resolves.toMatchObject({ changesetId: 555, versions: { r42: 8 }, closeFailed: true })
  })

  it('sends nothing more when the changeset cannot be opened', async () => {
    const { calls, fetchImpl } = fakeOsm({ 'PUT /api/0.6/changeset/create': () => new Response('denied', { status: 403 }) })

    await expect(uploadEdits(API, TOKEN, request, fetchImpl)).rejects.toThrow(/does not allow/)
    expect(calls).toHaveLength(1)
  })
})

describe('upload helpers', () => {
  it('rejects a changeset id that is not a number', async () => {
    const { fetchImpl } = fakeOsm({ 'PUT /api/0.6/changeset/create': () => new Response('oops') })
    await expect(createChangeset(API, TOKEN, {}, fetchImpl)).rejects.toThrow('did not return a changeset id')
  })

  it('rejects a relation response without the relation', async () => {
    const { fetchImpl } = fakeOsm({ 'GET /api/0.6/relation/42.json': () => new Response('{"elements":[]}') })
    await expect(fetchCurrent(API, TOKEN, { type: 'relation', id: 42 }, fetchImpl)).rejects.toThrow('Relation 42 was not in the response')
  })

  it('fills in missing member roles with an empty role', async () => {
    const { fetchImpl } = fakeOsm({
      'GET /api/0.6/relation/42.json': () =>
        new Response(JSON.stringify({ elements: [{ type: 'relation', id: 42, version: 3, members: [{ type: 'way', ref: 9 }] }] })),
    })
    await expect(fetchCurrent(API, TOKEN, { type: 'relation', id: 42 }, fetchImpl)).resolves.toEqual({
      type: 'relation',
      id: 42,
      version: 3,
      tags: {},
      members: [{ type: 'way', ref: 9, role: '' }],
    })
  })

  it('omits an empty source and trims the comment', () => {
    expect(changesetTags(' Fix ', '  ', 'Editor 1', '')).toEqual({ comment: 'Fix', created_by: 'Editor 1' })
    expect(changesetTags('Fix', 'survey', 'Editor 1', 'https://app.test/')).toEqual({
      comment: 'Fix',
      created_by: 'Editor 1',
      host: 'https://app.test/',
      source: 'survey',
    })
  })

  it('links to the changeset pages', () => {
    expect(changesetLinks(12).map((link) => link.url)).toEqual([
      'https://www.openstreetmap.org/changeset/12',
      'https://osmcha.org/changesets/12',
      'https://overpass-api.de/achavi/?changeset=12',
    ])
  })

  const ROUTE = JSON.stringify({
    elements: [
      { type: 'relation', id: 42, version: 1, tags: { name: 'A' }, members: [{ type: 'way', ref: 5, role: '' }] },
      { type: 'way', id: 5, version: 1, tags: { railway: 'subway' }, nodes: [1, 2] },
      { type: 'node', id: 1, version: 1, lat: 0, lon: 0 },
      { type: 'node', id: 2, version: 1, lat: 0, lon: 1 },
    ],
  })
  const savedRoute = (master: OsmRelation | null) => ({ value: recordToJson({ id: 42, data: parseOsmJson(ROUTE), master }), savedAt: 5 })

  it('puts saved objects in the saved route and keeps its saved time', async () => {
    const entries = new Map<string, { value: unknown; savedAt: number }>()
    const master: OsmRelation = { type: 'relation', id: 9, version: 2, tags: { colour: 'red' }, members: [{ type: 'relation', ref: 42, role: '' }] }
    const store = {
      get: vi.fn(async (key: string) => (key.startsWith('route/') ? savedRoute(master) : undefined)),
      set: vi.fn(async (key: string, entry: { value: unknown; savedAt: number }) => void entries.set(key, entry)),
    }
    const route = { ...loaded(42, { name: 'B' }), version: 2, members: [{ type: 'way' as const, ref: 5, role: '' }] }
    await new RouteLoader(API, { store }).saveElements([route, { ...master, version: 3, tags: { colour: 'blue' } }], [42])
    expect(entries.size).toBe(1)
    const [entry] = entries.values()
    expect(entry.savedAt).toBe(5)
    expect(entry.value).toMatchObject({ master: { version: 3, tags: { colour: 'blue' } } })
    expect((entry.value as { elements: unknown[] }).elements).toContainEqual(route)
  })

  it('leaves a missing route alone', async () => {
    const set = vi.fn(async () => undefined)
    const loader = new RouteLoader(API, { store: { get: async () => undefined, set } })
    await loader.saveElements([loaded(42, { name: 'B' })], [42])
    expect(set).not.toHaveBeenCalled()
  })
})
