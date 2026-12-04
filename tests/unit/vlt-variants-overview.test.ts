import { describe, expect, it } from 'vitest'
import { linesToGeoJSON } from '@/core/data/geojson'
import { type RouteSource } from '@/core/data/route'

// Route masters with two directions that share the Rodoviária and Cinelândia corridor but serve
// different stretches in between (as in route master 6667548, VLT Carioca Linha 1: routes 6667528 and 6667529).
const SHARED: [number, number][] = [
  [-43.2075, -22.8988],
  [-43.2050, -22.8982],
]
const OUTBOUND_ONLY: [number, number][] = [
  [-43.2050, -22.8982],
  [-43.1995, -22.8979],
  [-43.1966, -22.8975],
]
const RETURN_ONLY: [number, number][] = [
  [-43.2050, -22.8982],
  [-43.2004, -22.8953],
  [-43.1969, -22.8941],
]

function variant(id: number, lines: [number, number][][], ways: number[]): RouteSource {
  return {
    id,
    tags: { route: 'tram', ref: '1', network: 'VLT Carioca', operator: 'CONCESSIONARIA', colour: '#005cb9' },
    master: { id: 6667548, tags: { route_master: 'tram', colour: '#005cb9', ref: '1', name: 'VLT Carioca: Linha 1' } },
    lines,
    ways,
  }
}

const outbound = variant(6667528, [SHARED, OUTBOUND_ONLY], [1001, 1002])
const inbound = variant(6667529, [RETURN_ONLY, SHARED], [1003, 1001])

describe('zoomed-out view of a line with two directions', () => {
  it('draws the stretch each direction runs alone, and a shared way once', () => {
    const features = linesToGeoJSON([outbound, inbound], 10).features
    const coordinates = features.map((feature) => JSON.stringify(feature.geometry.coordinates))
    const drawnShared = coordinates.filter((text) => text === JSON.stringify(SHARED))
    expect(drawnShared).toHaveLength(1)
    expect(coordinates).toContain(JSON.stringify(OUTBOUND_ONLY))
    expect(coordinates).toContain(JSON.stringify(RETURN_ONLY))
  })

  it('draws every piece of a single route once, as before', () => {
    const features = linesToGeoJSON([outbound], 10).features
    expect(features).toHaveLength(2)
  })
})
