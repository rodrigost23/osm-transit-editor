import { describe, expect, it } from 'vitest'
import { linesToGeoJSON } from '@/core/data/geojson'
import { type RouteSource } from '@/core/data/route'

const track: [number, number][] = [
  [-43.19, -22.9],
  [-43.18, -22.91],
]

function route(id: number, colour: string, master?: string | null): RouteSource {
  return {
    id,
    tags: { route: 'subway', ref: '1', network: 'Metro Rio', colour },
    lines: [track],
    ways: [id * 10],
    stops: [],
    platforms: [],
    master: master === undefined ? undefined : master === null ? null : { id: 900, tags: { type: 'route_master', colour: master } },
  }
}

describe('the colour of a line on the map', () => {
  it('uses the route_master colour, not the colour of the first route', () => {
    const first = route(1, '#0000ff', '#005cb9')
    const edited = route(2, '#005cb9', '#005cb9')
    const collection = linesToGeoJSON([first, edited])
    expect(collection.features.length).toBeGreaterThan(0)
    for (const feature of collection.features) expect(feature.properties.colour).toBe('#005cb9')
  })

  it('falls back to the first route colour when there is no route_master', () => {
    const collection = linesToGeoJSON([route(1, '#0000ff', null), route(2, '#005cb9', null)])
    for (const feature of collection.features) expect(feature.properties.colour).toBe('#0000ff')
  })
})
