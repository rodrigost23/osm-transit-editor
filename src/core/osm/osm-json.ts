// Reads the JSON of the OSM API (map.json, relation/{id}/full.json and the other read calls). Nothing is left out:
// every object keeps its id, version, tags and members of any type.
import { emptyData, isOsmType, type OsmData } from './model'

export type { OsmData } from './model'

interface JsonElement {
  type?: string
  id?: number
  lat?: number
  lon?: number
  nodes?: number[]
  tags?: Record<string, string>
  members?: { type: string; ref: number; role?: string }[]
  version?: number
}

export function parseOsmJson(text: string): OsmData {
  const json = JSON.parse(text) as { elements?: JsonElement[] }
  if (!Array.isArray(json.elements)) throw new Error('Unexpected response: no elements list')
  const data = emptyData()
  for (const element of json.elements) {
    const { id, version } = element
    if (id === undefined) continue
    const tags = element.tags ?? {}
    const meta = version === undefined ? { id, tags } : { id, version, tags }
    if (element.type === 'node') {
      data.nodes.set(id, { type: 'node', ...meta, lat: element.lat ?? NaN, lon: element.lon ?? NaN })
    } else if (element.type === 'way') {
      data.ways.set(id, { type: 'way', ...meta, nodes: element.nodes ?? [] })
    } else if (element.type === 'relation') {
      data.relations.set(id, {
        type: 'relation',
        ...meta,
        members: (element.members ?? []).filter((member) => isOsmType(member.type)).map((member) => ({
          type: member.type as 'node' | 'way' | 'relation',
          ref: member.ref,
          role: member.role ?? '',
        })),
      })
    }
  }
  return data
}
