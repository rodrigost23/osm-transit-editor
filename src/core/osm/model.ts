// The OpenStreetMap objects as the API gives them. Everything the editor shows is derived from these,
// and every edit is a change to one of them.

export type Tags = Record<string, string>

export type OsmType = 'node' | 'way' | 'relation'

/** One OSM object, by type and id. */
export interface OsmRef {
  type: OsmType
  id: number
}

/** The short form of an OsmRef: "n" + node id, "w" + way id or "r" + relation id. */
export type RefKey = string

const PREFIX: Record<OsmType, string> = { node: 'n', way: 'w', relation: 'r' }
const TYPE_OF: Record<string, OsmType> = { n: 'node', w: 'way', r: 'relation' }

export function refKey(type: OsmType, id: number): RefKey {
  return `${PREFIX[type]}${id}`
}

/** The object a key names, or undefined when the key is not one. */
export function parseRefKey(key: RefKey): OsmRef | undefined {
  const type = TYPE_OF[key[0]]
  const id = Number(key.slice(1))
  return type && Number.isInteger(id) && key.length > 1 ? { type, id } : undefined
}

export function isOsmType(value: string): value is OsmType {
  return value === 'node' || value === 'way' || value === 'relation'
}

interface OsmBase {
  id: number
  /** The version on the server when the object was read. Missing in answers that do not carry it. */
  version?: number
  tags: Tags
}

export interface OsmNode extends OsmBase {
  type: 'node'
  lat: number
  lon: number
}

export interface OsmWay extends OsmBase {
  type: 'way'
  /** Node ids in order. */
  nodes: number[]
}

export interface OsmMember {
  type: OsmType
  ref: number
  role: string
}

export interface OsmRelation extends OsmBase {
  type: 'relation'
  /** Members in relation order, of any type. */
  members: OsmMember[]
}

export type OsmElement = OsmNode | OsmWay | OsmRelation

/** A set of OSM objects, by type and id. */
export interface OsmData {
  nodes: Map<number, OsmNode>
  ways: Map<number, OsmWay>
  relations: Map<number, OsmRelation>
}

export const emptyData = (): OsmData => ({ nodes: new Map(), ways: new Map(), relations: new Map() })

export function keyOf(element: OsmElement): RefKey {
  return refKey(element.type, element.id)
}

export function getElement(data: OsmData, type: OsmType, id: number): OsmElement | undefined {
  if (type === 'node') return data.nodes.get(id)
  if (type === 'way') return data.ways.get(id)
  return data.relations.get(id)
}

/** Adds or replaces an object. */
export function putElement(data: OsmData, element: OsmElement): void {
  if (element.type === 'node') data.nodes.set(element.id, element)
  else if (element.type === 'way') data.ways.set(element.id, element)
  else data.relations.set(element.id, element)
}

export function allElements(data: OsmData): OsmElement[] {
  return [...data.nodes.values(), ...data.ways.values(), ...data.relations.values()]
}

/** A copy of the data with the given objects added or replaced. The input is not changed. */
export function withElements(data: OsmData, elements: Iterable<OsmElement>): OsmData {
  const copy: OsmData = { nodes: new Map(data.nodes), ways: new Map(data.ways), relations: new Map(data.relations) }
  for (const element of elements) putElement(copy, element)
  return copy
}

/** Plain JSON for saving: the objects as a list, as the API gives them. */
export function dataToJson(data: OsmData): OsmElement[] {
  return allElements(data)
}

/** Reads what dataToJson wrote. Anything that is not an object with a known type and an id is left out. */
export function dataFromJson(elements: unknown): OsmData {
  const data = emptyData()
  if (!Array.isArray(elements)) return data
  for (const element of elements as OsmElement[]) {
    if (element && typeof element.id === 'number' && isOsmType(element.type)) putElement(data, element)
  }
  return data
}
