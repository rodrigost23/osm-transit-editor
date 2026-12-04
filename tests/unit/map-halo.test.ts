import { describe, expect, it } from 'vitest'
import { stopsToGeoJSON } from '@/core/data/geojson'
import { haloOf } from '@/core/map/halo'
import type { RouteSource } from '@/core/data/route'
import { objectInfo } from '@/ui/objects/object-info'
import { resolvePanelView } from '@/core/map/panel-view'
import { formatHash, parseSelection } from '@/core/map/position'

const route: RouteSource = {
  id: 1,
  tags: { route: 'subway' },
  lines: [],
  stops: [{ key: 'n1', name: 'Carioca', lat: -22.9, lon: -43.18 }],
  platforms: [
    { key: 'w2', name: 'P1', ref: '', lat: -22.9, lon: -43.18, outline: [[-43.18, -22.9], [-43.179, -22.9]] },
  ],
  stopAreas: [
    {
      id: 99,
      name: 'Carioca station',
      members: [
        { key: 'n1', role: 'stop', kind: 'Stop position', lat: -22.9, lon: -43.18 },
        { key: 'n5', role: 'stop', kind: 'Stop position', lat: -22.901, lon: -43.181 },
        { key: 'n6', role: '', kind: 'Entrance', lat: -22.902, lon: -43.182 },
      ],
    },
  ],
}

describe('haloOf', () => {
  it('is empty without a selection or when the object is not loaded', () => {
    expect(haloOf([route], null).features).toEqual([])
    expect(haloOf([route], 'n404').features).toEqual([])
  })

  it('is a ring around a node', () => {
    expect(haloOf([route], 'n1').features.map((feature) => feature.geometry)).toEqual([{ type: 'Point', coordinates: [-43.18, -22.9] }])
    expect(haloOf([route], 'n6').features[0].geometry.type).toBe('Point')
  })

  it('is the outline of a platform way', () => {
    expect(haloOf([route], 'w2').features[0].geometry).toEqual({ type: 'LineString', coordinates: [[-43.18, -22.9], [-43.179, -22.9]] })
  })

  it('is a ring around each stop of a stop_area, not its entrances', () => {
    const halo = haloOf([route], 'r99')
    expect(halo.features.map((feature) => feature.geometry.coordinates)).toEqual([[-43.18, -22.9], [-43.181, -22.901]])
  })
})

describe('an object selected without a station', () => {
  it('shows the object page with no line and no station', () => {
    expect(resolvePanelView({ hasLine: false, hasStation: false, hasObject: true, changesOpen: false, pendingCount: 0 })).toBe('object')
  })

  it('round-trips obj= in the link without station=', () => {
    const hash = formatHash({ zoom: 17, lat: -22.9, lon: -43.18 }, { line: null, station: null, object: 'n1' })
    expect(hash).toBe('#map=17.00/-22.90000/-43.18000&obj=n1')
    expect(parseSelection(hash)).toEqual({ line: null, station: null, object: 'n1' })
  })

  it('builds the page of a node without a route context', () => {
    const info = objectInfo('n1', [route], null)
    expect(info.kind).toBe('stop')
    expect(info.inRoute).toBeNull()
    expect(info.usedBy.map((usage) => usage.route.id)).toEqual([1])
  })
})

describe('a stop_area page', () => {
  it('has its name and members, and no tags unless they were loaded', () => {
    const info = objectInfo('r99', [route], null)
    expect(info.kind).toBe('area')
    expect(info.name).toBe('Carioca station')
    expect(info.members?.map((member) => member.key)).toEqual(['n1', 'n5', 'n6'])
    expect(info.tags).toBeNull()
  })
})

describe('feature identity', () => {
  it('gives each stop its ref and the stop_area that holds it', () => {
    const [first] = stopsToGeoJSON([route]).features
    expect(first.properties.ref).toBe('n1')
    expect(first.properties.area).toBe('99')
  })

  it('leaves the area out when no loaded stop_area holds the stop', () => {
    const [first] = stopsToGeoJSON([{ ...route, stopAreas: [] }]).features
    expect(first.properties.area).toBeUndefined()
  })
})
