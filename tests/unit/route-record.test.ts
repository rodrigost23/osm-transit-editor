import { describe, expect, it } from 'vitest'
import { deriveRoute, masterElement, recordElement, recordFromJson, recordToJson, routeElement, routeHolds, withPending, withReplaced, type RouteRecord } from '@/core/data/route'
import { rebase } from '@/core/osm/changes'
import type { OsmElement, OsmRelation } from '@/core/osm/model'
import { parseOsmJson } from '@/core/osm/osm-json'

const data = parseOsmJson(
  JSON.stringify({
    elements: [
      { type: 'node', id: 1, version: 1, lat: 0, lon: 0, tags: { public_transport: 'stop_position', name: 'A' } },
      { type: 'node', id: 2, version: 1, lat: 0, lon: 1, tags: { public_transport: 'stop_position', name: 'B' } },
      { type: 'way', id: 10, version: 1, nodes: [1, 2], tags: { railway: 'subway' } },
      {
        type: 'relation',
        id: 7,
        version: 5,
        tags: { type: 'route', route: 'subway', ref: '1' },
        members: [
          { type: 'node', ref: 1, role: 'stop' },
          { type: 'node', ref: 2, role: 'stop' },
          { type: 'way', ref: 10, role: '' },
        ],
      },
    ],
  }),
)
const master: OsmRelation = { type: 'relation', id: 50, version: 2, tags: { type: 'route_master', colour: '#ff0000' }, members: [{ type: 'relation', ref: 7, role: '' }] }
const stopAreas = parseOsmJson(
  JSON.stringify({
    elements: [
      { type: 'node', id: 1, version: 1, lat: 0, lon: 0, tags: { public_transport: 'stop_position', name: 'A' } },
      { type: 'relation', id: 90, version: 1, tags: { public_transport: 'stop_area', name: 'Station A' }, members: [{ type: 'node', ref: 1, role: 'stop' }, { type: 'node', ref: 3, role: '' }] },
    ],
  }),
)
const record: RouteRecord = { id: 7, data, master, stopAreas }

describe('deriveRoute', () => {
  it('derives what the map and panels show from the OSM objects', () => {
    const route = deriveRoute(record)
    expect(route).toMatchObject({ id: 7, version: 5, ways: [10], lines: [[[0, 0], [1, 0]]], master: { id: 50, tags: { colour: '#ff0000' } } })
    expect(route.stops?.map((stop) => stop.key)).toEqual(['n1', 'n2'])
    expect(route.stopAreas).toEqual([
      {
        id: 90,
        name: 'Station A',
        members: [
          { key: 'n1', role: 'stop', name: 'A', kind: 'Stop position', lat: 0, lon: 0 },
          { key: 'n3', role: '', name: '', kind: 'Unknown (not loaded)' },
        ],
      },
    ])
    expect(route.raw).toBe(record)
  })

  it('gives the relations to edit', () => {
    const route = deriveRoute(record)
    expect(routeElement(route)).toBe(data.relations.get(7))
    expect(masterElement(route)).toBe(master)
    expect(masterElement({ ...route, raw: undefined, master: null })).toBeNull()
  })

  it('saves and reads a record as plain JSON', () => {
    const copy = recordFromJson(JSON.parse(JSON.stringify(recordToJson(record))))
    expect(copy && deriveRoute(copy)).toEqual(deriveRoute(record))
    expect(recordFromJson({ id: 7, tags: {}, lines: [] })).toBeUndefined()
  })
})

describe('changes to the objects of a route', () => {
  it('finds an object anywhere in the record', () => {
    expect(recordElement(record, 'r50')).toBe(master)
    expect(recordElement(record, 'r90')?.tags.name).toBe('Station A')
    expect(recordElement(record, 'w10')?.type).toBe('way')
    expect(recordElement(record, 'r99')).toBeUndefined()
    expect(routeHolds(deriveRoute(record), 'n2')).toBe(true)
  })

  it('derives the route again with replaced objects, and leaves the record alone when nothing it holds changes', () => {
    const moved: OsmElement = { ...data.nodes.get(2)!, lon: 2 }
    const updated = withReplaced(record, new Map([['n2', moved]]))
    expect(deriveRoute(updated).lines).toEqual([[[0, 0], [2, 0]]])
    expect(record.data.nodes.get(2)?.lon).toBe(1)
    expect(withReplaced(record, new Map([['n99', { ...moved, id: 99 }]]))).toBe(record)
  })

  it('shows pending edits on top of the server copy', () => {
    const route = deriveRoute(record)
    const edited = { ...master, tags: { ...master.tags, colour: '#00ff00' } }
    const shown = withPending(route, ['r50', 'r1234'], (server) => (server.id === 50 ? edited : undefined))
    expect(shown.master?.tags.colour).toBe('#00ff00')
    expect(withPending(route, ['r50'], () => undefined)).toBe(route)
  })
})

describe('rebase', () => {
  const route = data.relations.get(7)!
  it('takes the changed fields from the user and the rest from the server', () => {
    const mine = { ...route, tags: { ...route.tags, ref: '2' } }
    const server = { ...route, version: 6, members: route.members.slice(0, 2) }
    expect(rebase(route, mine, server)).toEqual({ element: { ...server, tags: mine.tags }, conflicts: [] })
  })

  it('reports a field changed on both sides', () => {
    const mine = { ...route, members: route.members.slice(1) }
    const server = { ...route, version: 6, members: [] }
    expect(rebase(route, mine, server).conflicts).toEqual(['members'])
  })
})
