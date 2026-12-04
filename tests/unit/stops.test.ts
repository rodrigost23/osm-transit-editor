import { describe, expect, it } from 'vitest'
import { contrastText, linesToGeoJSON, modeLabel, platformsOfStop, platformAreasToGeoJSON, platformsToGeoJSON, stationEntrancesToGeoJSON, stationExtent, stationDetails, sharedStationsToGeoJSON, stationClusters, stopsToGeoJSON } from '@/core/data/geojson'
import { stopAreaOfObject, type RouteSource, type StopArea } from '@/core/data/route'
import { parseOsmJson } from '@/core/osm/osm-json'
import { relationRoute } from '@/core/data/route'

const stop = { key: 'n1', name: 'Carioca', lat: -22.9, lon: -43.18 }

describe('relationRoute stops', () => {
  it('keeps stop nodes and platforms, not entrances or other members', () => {
    const data = parseOsmJson(
      JSON.stringify({
        elements: [
          { type: 'node', id: 1, lat: -22.9, lon: -43.18, tags: { name: 'Carioca' } },
          { type: 'node', id: 2, lat: -22.91, lon: -43.19, tags: { name: 'Carioca' } },
          { type: 'node', id: 3, lat: NaN, lon: 0 },
          { type: 'node', id: 4, lat: -22.8, lon: -43.1 },
          { type: 'node', id: 5, lat: -22.8, lon: -43.3 },
          { type: 'node', id: 6, lat: -22.85, lon: -43.2, tags: { railway: 'subway_entrance' } },
          { type: 'way', id: 10, nodes: [4, 5], tags: { railway: 'platform', name: 'Plat' } },
          { type: 'way', id: 11, nodes: [4, 5], tags: { railway: 'rail' } },
          {
            type: 'relation',
            id: 7,
            tags: { ref: '1' },
            members: [
              { type: 'node', ref: 1, role: 'stop' },
              { type: 'node', ref: 2, role: 'stop_exit_only' },
              { type: 'node', ref: 3, role: 'stop_entry_only' },
              { type: 'node', ref: 999, role: 'stop' },
              { type: 'node', ref: 6, role: 'subway_entrance' },
              { type: 'way', ref: 10, role: 'platform' },
              { type: 'node', ref: 4, role: 'label' },
              { type: 'way', ref: 11, role: '' },
            ],
          },
        ],
      }),
    )
    const route = relationRoute(data, 7)
    expect(route.stops).toEqual([
      { ...stop, role: 'stop' },
      { key: 'n2', name: 'Carioca', lat: -22.91, lon: -43.19, role: 'stop_exit_only' },
    ])
    expect(route.lines).toEqual([[[-43.1, -22.8], [-43.3, -22.8]]])
    expect(route.platforms).toHaveLength(1)
    expect(route.platforms?.[0]).toMatchObject({ key: 'w10', name: 'Plat', ref: '', outline: [[-43.1, -22.8], [-43.3, -22.8]] })
    expect(route.platforms?.[0].lat).toBeCloseTo(-22.8)
    expect(route.platforms?.[0].lon).toBeCloseTo(-43.2)
  })

  it('keeps platform nodes with their name and ref, and skips platform members without geometry', () => {
    const data = parseOsmJson(
      JSON.stringify({
        elements: [
          { type: 'node', id: 1, lat: -22.9, lon: -43.18, tags: { public_transport: 'platform', name: 'Uruguai', ref: '2' } },
          { type: 'node', id: 2, lat: NaN, lon: 0 },
          { type: 'node', id: 3, lat: -22.9, lon: -43.18 },
          { type: 'way', id: 10, nodes: [3], tags: { railway: 'platform' } },
          { type: 'way', id: 11, nodes: [1, 99], tags: { railway: 'platform' } },
          { type: 'way', id: 12, nodes: [1], tags: { railway: 'platform' } },
          { type: 'way', id: 13, nodes: [88], tags: { railway: 'platform' } },
          {
            type: 'relation',
            id: 7,
            tags: { route: 'subway' },
            members: [
              { type: 'node', ref: 1, role: 'platform' },
              { type: 'node', ref: 2, role: 'platform' },
              { type: 'node', ref: 77, role: 'platform' },
              { type: 'way', ref: 10, role: 'platform_entry_only' },
              { type: 'way', ref: 11, role: 'platform_exit_only' },
              { type: 'way', ref: 12, role: 'platform' },
              { type: 'way', ref: 99, role: 'platform' },
              { type: 'way', ref: 13, role: 'platform' },
            ],
          },
        ],
      }),
    )
    const route = relationRoute(data, 7)
    // Node 1 is kept as a node. Ways with one node or with a missing node have no outline to draw.
    expect(route.platforms).toEqual([
      { key: 'n1', name: 'Uruguai', ref: '2', lat: -22.9, lon: -43.18 },
      { key: 'w10', name: '', ref: '', lat: -22.9, lon: -43.18, outline: undefined },
      { key: 'w11', name: '', ref: '', lat: -22.9, lon: -43.18, outline: undefined },
      { key: 'w12', name: '', ref: '', lat: -22.9, lon: -43.18, outline: undefined },
    ])
  })
})

describe('platformsToGeoJSON and platformsOfStop', () => {
  const outline: [number, number][] = [[-43.2, -22.9], [-43.21, -22.91]]
  const platform = { key: 'w5', name: 'Carioca', ref: '', lat: -22.905, lon: -43.205, outline }
  const route = (id: number, colour: string, platforms?: RouteSource['platforms']): RouteSource => ({
    id,
    tags: { colour },
    lines: [],
    platforms,
  })

  it('draws each platform outline once for each line that lists it, in that line colour, and skips platform nodes', () => {
    const collection = platformsToGeoJSON([
      route(9, '#00aa00', [platform]),
      route(3, '#ff0000', [platform, { key: 'n1', name: '', ref: '', lat: 0, lon: 0 }]),
      route(4, '#0000ff'),
    ])
    expect(collection).toEqual({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: outline }, properties: { ref: 'w5', colour: '#ff0000', lines: ['||'] } }],
    })
  })

  it('draws a platform shared by two lines once for each, so the selected line shows its own colour', () => {
    const blue = { ...route(1, '#0000ff', [platform]), tags: { colour: '#0000ff', ref: 'A' } }
    const yellow = { ...route(2, '#ffcc00', [platform]), tags: { colour: '#ffcc00', ref: 'B' } }
    const features = platformsToGeoJSON([blue, yellow]).features
    expect(features.map((feature) => feature.properties)).toEqual([
      { ref: 'w5', colour: '#0000ff', lines: ['A||'] },
      { ref: 'w5', colour: '#ffcc00', lines: ['B||'] },
    ])
  })

  it('draws a closed platform outline as an area, and leaves it out of the lines', () => {
    const ring: [number, number][] = [[-43.2, -22.9], [-43.21, -22.9], [-43.21, -22.91], [-43.2, -22.9]]
    const area = { key: 'w6', name: '', ref: '', lat: -22.905, lon: -43.205, outline: ring }
    const routes = [route(2, '#00aa00', [area, platform])]
    expect(platformAreasToGeoJSON(routes)).toEqual({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { ref: 'w6', colour: '#00aa00', lines: ['||'] } }],
    })
    expect(platformsToGeoJSON(routes).features.map((feature) => feature.geometry.coordinates)).toEqual([outline])
  })

  it('finds the platforms of a station by standing within 150 m of the stop, whatever their names', () => {
    const near = { key: 'w6', name: '', ref: '', lat: -22.9051, lon: -43.2051, outline }
    const far = { key: 'w7', name: '', ref: '', lat: -22.95, lon: -43.3, outline }
    const other = { key: 'w8', name: 'Uruguai', ref: '', lat: -22.9051, lon: -43.2051, outline }
    const withPlatforms = route(1, '#ff0000', [platform, near, far, other])
    const stationStop = { key: 'n9', name: 'Carioca - Sentido Uruguai', lat: -22.9051, lon: -43.2051 }
    expect(platformsOfStop(withPlatforms, stationStop).map((item) => item.key)).toEqual(['w5', 'w6', 'w8'])
    expect(platformsOfStop(withPlatforms, { ...stationStop, name: '' }).map((item) => item.key)).toEqual(['w5', 'w6', 'w8'])
    expect(platformsOfStop(route(2, '#ff0000'), stop)).toEqual([])
  })
})

const withRef = (route: RouteSource, ref: string): RouteSource => ({ ...route, tags: { ...route.tags, ref }, lines: [[[-43.2, -22.9], [-43.1, -22.9]]], ways: [route.id] })

describe('stopsToGeoJSON', () => {
  const route = (id: number, colour: string, stops?: RouteSource['stops']): RouteSource => ({
    id,
    tags: { colour },
    lines: [],
    stops,
  })

  it('draws one dot per stop, in the colour of the lowest route id, and names a station once', () => {
    const collection = stopsToGeoJSON([
      route(9, '#00aa00', [stop]),
      route(3, '#ff0000', [stop, { ...stop, key: 'n2', lat: -22.9001, lon: -43.1801 }, { ...stop, key: 'n3', name: 'Uruguai' }]),
    ])
    expect(collection.features.map((feature) => feature.properties)).toEqual([
      { ref: 'n1', name: 'Carioca', label: 'Carioca', primary: 'true', pill: 'false', colour: '#ff0000', lines: ['||'], stopLines: ['||'], colours: ['#ff0000'], image: 'dot-#ff0000' },
      { ref: 'n2', name: 'Carioca', label: '', primary: 'false', pill: 'false', colour: '#ff0000', lines: ['||'], stopLines: ['||'], colours: ['#ff0000'], image: 'dot-#ff0000' },
      { ref: 'n3', name: 'Carioca', label: '', primary: 'false', pill: 'false', colour: '#ff0000', lines: ['||'], stopLines: ['||'], colours: ['#ff0000'], image: 'dot-#ff0000' },
    ])
    expect(collection.features[0].geometry).toEqual({ type: 'Point', coordinates: [-43.18, -22.9] })
    expect(collection.features[1].geometry).toEqual({ type: 'Point', coordinates: [-43.1801, -22.9001] })
  })

  it('joins stops of different names within 150 m into one station, and keeps same-name stops apart when far', () => {
    const metro = { key: 'n1', name: 'Centro / Central do Brasil', lat: -22.9, lon: -43.18 }
    const train = { key: 'n2', name: 'Central do Brasil', lat: -22.9005, lon: -43.1805 }
    const far = { key: 'n3', name: 'Centro / Central do Brasil', lat: -22.95, lon: -43.3 }
    const collection = stopsToGeoJSON([withRef(route(1, '#ff0000', [metro]), 'A'), withRef(route(2, '#00aa00', [train, far]), 'B')])
    const byKey = collection.features.map((feature) => [feature.properties.primary, (feature.properties.lines as string[]).length])
    expect(byKey).toEqual([['true', 2], ['false', 2], ['true', 1]])
    expect(collection.features[0].properties.lines).toHaveLength(2)
  })

  it('treats routes saved without stops as having none', () => {
    expect(stopsToGeoJSON([route(1, '#fff')]).features).toEqual([])
  })
})

describe('stationClusters', () => {
  it('joins stops within 150 m, transitively, and not stops further apart', () => {
    const at = (key: string, lat: number, lon: number) => ({ key, name: '', lat, lon })
    const clusters = stationClusters([
      { id: 1, tags: {}, lines: [], stops: [at('a', -22.9, -43.18), at('b', -22.9012, -43.18), at('c', -22.9024, -43.18), at('d', -22.95, -43.3)] },
    ])
    expect(clusters.get('a')).toBe(clusters.get('c'))
    expect(clusters.get('d')).not.toBe(clusters.get('a'))
  })

  const at = (key: string, lat: number, lon: number) => ({ key, name: '', lat, lon })
  const area = (id: number, ...keys: string[]) => ({ id, name: '', members: keys.map((key) => ({ key, role: '' })) })

  it('joins stops of the same stop area even when they are far apart', () => {
    const clusters = stationClusters([{ id: 1, tags: {}, lines: [], stops: [at('a', -22.9, -43.18), at('b', -22.95, -43.3)], stopAreas: [area(7, 'a', 'b')] }])
    expect(clusters.get('a')).toBe(clusters.get('b'))
  })

  it('keeps close stops of different stop areas apart', () => {
    const clusters = stationClusters([{ id: 1, tags: {}, lines: [], stops: [at('a', -22.9, -43.18), at('b', -22.9005, -43.18)], stopAreas: [area(7, 'a'), area(8, 'b')] }])
    expect(clusters.get('a')).not.toBe(clusters.get('b'))
  })
})

describe('contrastText', () => {
  it('picks black on light colours and white on dark ones, with short hex too', () => {
    expect(contrastText('#f58220')).toBe('#000000')
    expect(contrastText('#1e3a8a')).toBe('#ffffff')
    expect(contrastText('#fff')).toBe('#000000')
    expect(contrastText('#000')).toBe('#ffffff')
  })
})

describe('linesToGeoJSON', () => {
  const tags = { ref: '1', network: 'Metrô', operator: 'Metrô Rio', colour: '#f58220' }

  it('draws each way of a line once: the longest route first, then the ways only another route runs', () => {
    const forward: RouteSource = { id: 5, tags, lines: [[[0, 0], [1, 1]], [[1, 1], [2, 2]]], ways: [100, 101] }
    // The other direction shares way 101 and takes a side way 300 of its own: that way is drawn too.
    const backward: RouteSource = { id: 6, tags, lines: [[[2, 2], [1, 1]], [[1, 1], [1.2, 0.2]]], ways: [101, 300] }
    const other: RouteSource = { id: 9, tags: { ref: '2' }, lines: [[[5, 5], [6, 6]]], ways: [200] }
    const collection = linesToGeoJSON([backward, forward, other])
    expect(collection.features.map((feature) => feature.geometry.coordinates)).toEqual([
      [[0, 0], [1, 1]],
      [[1, 1], [2, 2]],
      [[1, 1], [1.2, 0.2]],
      [[5, 5], [6, 6]],
    ])
    expect(collection.features[0].properties.colour).toBe('#f58220')
  })

})

describe('modeLabel', () => {
  it('names the mode from the route tag, and keeps unknown tags as they are', () => {
    expect(modeLabel({ id: 1, tags: { route: 'tram' }, lines: [] })).toBe('Tram')
    expect(modeLabel({ id: 2, tags: { route: 'subway' }, lines: [] })).toBe('Metro')
    expect(modeLabel({ id: 3, tags: { route: 'funicular' }, lines: [] })).toBe('funicular')
    expect(modeLabel({ id: 4, tags: {}, lines: [] })).toBe('')
  })
})

describe('sharedStationsToGeoJSON', () => {
  it('lists only stations served by two or more lines, with the colour of each', () => {
    const red: RouteSource = {
      id: 1,
      tags: { ref: 'R', colour: '#ff0000' },
      lines: [[[0, 0], [1, 0]]],
      ways: [100],
      stops: [
        { key: 'n1', name: 'Shared', lat: 0, lon: 0.5 },
        { key: 'n2', name: 'Alone', lat: 0, lon: 0.9 },
      ],
    }
    const green: RouteSource = {
      id: 2,
      tags: { ref: 'G', colour: '#00ff00' },
      lines: [[[0, 0], [1, 0]]],
      ways: [100],
      stops: [{ key: 'n3', name: 'Shared', lat: 0, lon: 0.5 }],
    }
    const collection = sharedStationsToGeoJSON([red, green])
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].geometry.coordinates[0]).toBeCloseTo(0.5, 9)
    expect(collection.features[0].geometry.coordinates[1]).toBeCloseTo(0, 9)
    expect(collection.features[0].properties.colourA).toBe('#ff0000')
    expect(collection.features[0].properties.colourB).toBe('#00ff00')
    // An east-west track: the shape lies north-south, a quarter turn from the track.
    expect(collection.features[0].properties.angle).toBeCloseTo(90)
  })
})

describe('stations with a direction in their name', () => {
  it('draws the two stop positions of one station once, as the same station', () => {
    const route = (id: number, name: string, key: string): RouteSource => ({
      id,
      tags: { ref: String(id) },
      lines: [[[0, 0], [1, 0]]],
      ways: [100 + id],
      stops: [{ key, name, lat: 0, lon: 0.5 }],
    })
    const sharing = [
      route(1, 'Cardeal Arcoverde - Sentido Uruguai', 'n1'),
      route(2, 'Cardeal Arcoverde - Sentido Gen. Osório / Jd. Oceânico', 'n2'),
    ]
    expect(stopsToGeoJSON(sharing).features.map((feature) => feature.properties.label)).toEqual(['Cardeal Arcoverde', ''])
    expect(sharedStationsToGeoJSON(sharing).features).toHaveLength(1)
  })
})

describe('station shape orientation', () => {
  it('turns the same way when a line traverses the track the other way round', () => {
    const forward: RouteSource = { id: 1, tags: { ref: 'F', colour: '#ff0000' }, lines: [[[0, 0], [1, 0]]], ways: [100], stops: [{ key: 'n1', name: 'Joint', lat: 0, lon: 0.5 }] }
    const backward: RouteSource = { id: 2, tags: { ref: 'K', colour: '#00ff00' }, lines: [[[1, 0], [0, 0]]], ways: [100], stops: [{ key: 'n2', name: 'Joint', lat: 0, lon: 0.5 }] }
    const [station] = sharedStationsToGeoJSON([forward, backward]).features
    expect(station.properties.angle).toBeCloseTo(90)
  })
})

describe('stationDetails', () => {
  it('lists the other route stop, its platforms and the platforms this route does not list', () => {
    const outline: [number, number][] = [[-43.2, -22.9], [-43.21, -22.91]]
    const shared = { key: 'w1', name: 'Carioca', ref: '', lat: -22.9005, lon: -43.1805, outline }
    const onlyOther = { key: 'w2', name: 'Carioca', ref: '', lat: -22.9005, lon: -43.1805, outline }
    const here: RouteSource = { id: 1, tags: { colour: '#ff0000' }, lines: [], stops: [stop], platforms: [shared] }
    const there: RouteSource = {
      id: 2,
      tags: { colour: '#ff0000', to: 'Uruguai' },
      lines: [],
      stops: [{ key: 'n8', name: 'Carioca - Sentido Uruguai', lat: -22.9, lon: -43.18, role: 'stop_exit_only' }],
      platforms: [shared, onlyOther],
    }
    const details = stationDetails([here, there], here, stop)
    expect(details.platforms.map((platform) => platform.key)).toEqual(['w1'])
    expect(details.otherStops).toEqual([{ route: there, stop: there.stops?.[0] }])
    expect(details.otherPlatforms.map((item) => item.platform.key)).toEqual(['w2'])
  })

  it('has no other stops when the line has one route', () => {
    const only: RouteSource = { id: 1, tags: {}, lines: [], stops: [stop] }
    expect(stationDetails([only], only, stop)).toEqual({ otherStops: [], platforms: [], otherPlatforms: [] })
  })
})

describe('capsule and dot of a station', () => {
  const drawn = (id: number, ref: string, stops: RouteSource['stops'], line: [number, number][] = [[-43.2, -22.9], [-43.1, -22.9]]): RouteSource => ({
    id,
    tags: { ref, colour: id === 1 ? '#ff0000' : '#00aa00' },
    lines: [line],
    ways: [id],
    stops,
  })
  const hub = { key: 'n1', name: 'Hub', lat: -22.9, lon: -43.15 }

  it('marks a station served by two lines in their main routes, so its dot is hidden for the capsule', () => {
    const features = stopsToGeoJSON([drawn(1, 'A', [hub]), drawn(2, 'B', [{ ...hub, key: 'n2' }])]).features
    expect(features.map((feature) => feature.properties.pill)).toEqual(['true', 'true'])
  })

  it('keeps the dot when the second line only stops on a variant, since no capsule is drawn', () => {
    const longMain = drawn(2, 'B', [], [[-43.3, -22.9], [-43.0, -22.9]])
    const variant = drawn(3, 'B', [{ ...hub, key: 'n2' }])
    const routes = [drawn(1, 'A', [hub]), longMain, variant]
    expect(sharedStationsToGeoJSON(routes).features).toHaveLength(0)
    expect(stopsToGeoJSON(routes).features.map((feature) => feature.properties.pill)).toEqual(['false', 'false'])
  })
})

describe('capsule direction', () => {
  const horizontal = (id: number, ref: string, stops: RouteSource['stops']): RouteSource => ({
    id,
    tags: { ref, colour: id === 1 ? '#ff0000' : '#00aa00' },
    lines: [[[0, 0], [1, 0]]],
    ways: [100],
    stops,
  })

  it('takes the direction from the routes that stop at the station, not from routes passing nearby', () => {
    const hub = { key: 'n1', name: 'Hub', lat: 0, lon: 0.5 }
    const passing: RouteSource = {
      id: 3,
      tags: { ref: 'P', colour: '#0000ff' },
      lines: [[[0.5001, -0.5], [0.5001, 0], [0.5001, 0.5]]],
      ways: [200],
    }
    const [feature] = sharedStationsToGeoJSON([horizontal(1, 'A', [hub]), horizontal(2, 'B', [{ ...hub, key: 'n2' }]), passing]).features
    // The line across a horizontal track points up and down on the screen.
    expect(Math.abs(feature.properties.angle)).toBeCloseTo(90, 5)
  })
})

describe('station entrances and extent', () => {
  const stop = { key: 'n1', name: 'Carioca', lat: -22.9, lon: -43.2 }
  const route: RouteSource = {
    id: 1,
    tags: {},
    lines: [],
    stops: [stop],
    stopAreas: [
      {
        id: 9,
        name: 'Carioca',
        members: [
          { key: 'n1', role: 'stop', kind: 'Stop position', lat: -22.9, lon: -43.2 },
          { key: 'n2', role: 'entry_only', kind: 'Entrance', name: 'Rua A', lat: -22.901, lon: -43.201 },
          { key: 'n3', role: '', kind: 'Entrance', lat: -22.899, lon: -43.199 },
          { key: 'n4', role: '', kind: 'Entrance' },
        ],
      },
    ],
  }

  it('turns the located entrances of the station area into icon points by use', () => {
    const features = stationEntrancesToGeoJSON(route, route.stopAreas![0]).features
    expect(features.map((feature) => feature.properties.icon)).toEqual(['entrance-entry', 'entrance-both'])
  })

  it('fits the stop and every located member of the area', () => {
    const details = { otherStops: [], platforms: [], otherPlatforms: [] }
    expect(stationExtent(route, stop, details)).toEqual([[-43.201, -22.901], [-43.199, -22.899]])
  })
})

describe('stopAreaOfObject', () => {
  const area = { id: 7, name: 'A', members: [{ key: 'n1', role: '', kind: 'Stop position' }] } as unknown as StopArea
  const routes = [{ id: 1, tags: {}, lines: [], stopAreas: [area] }] as unknown as RouteSource[]

  it('finds the area of a member, or the area itself by its relation key', () => {
    expect(stopAreaOfObject(routes, 'n1')?.area).toBe(area)
    expect(stopAreaOfObject(routes, 'r7')?.area).toBe(area)
    expect(stopAreaOfObject(routes, 'n2')).toBeUndefined()
    expect(stopAreaOfObject(routes, 'r8')).toBeUndefined()
  })
})
