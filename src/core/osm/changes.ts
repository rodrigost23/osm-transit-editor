// Changes to OSM objects, compared field by field: tags, the members of a relation, the nodes of a way and the
// position of a node. Used for the pending edits, for showing them on the map and for the upload.
import type { OsmElement } from './model'
import { tagsEqual } from './tags'

export type Field = 'tags' | 'members' | 'nodes' | 'position'

const FIELDS: Field[] = ['tags', 'members', 'nodes', 'position']

function sameList<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): boolean {
  return a.length === b.length && a.every((item, index) => same(item, b[index]))
}

/** Whether two copies of one object agree on a field. A field the object's type does not have always agrees. */
export function sameField(a: OsmElement, b: OsmElement, field: Field): boolean {
  if (field === 'tags') return tagsEqual(a.tags, b.tags)
  if (field === 'members') {
    if (a.type !== 'relation' || b.type !== 'relation') return true
    return sameList(a.members, b.members, (x, y) => x.type === y.type && x.ref === y.ref && x.role === y.role)
  }
  if (field === 'nodes') {
    if (a.type !== 'way' || b.type !== 'way') return true
    return sameList(a.nodes, b.nodes, (x, y) => x === y)
  }
  if (a.type !== 'node' || b.type !== 'node') return true
  return a.lat === b.lat && a.lon === b.lon
}

/** The fields that differ between two copies of one object. */
export function changedFields(before: OsmElement, after: OsmElement): Field[] {
  return FIELDS.filter((field) => !sameField(before, after, field))
}

/** The copy with one field taken from another copy of the same object. */
function withField(target: OsmElement, source: OsmElement, field: Field): OsmElement {
  if (field === 'tags') return { ...target, tags: source.tags }
  if (field === 'members' && target.type === 'relation' && source.type === 'relation') return { ...target, members: source.members }
  if (field === 'nodes' && target.type === 'way' && source.type === 'way') return { ...target, nodes: source.nodes }
  if (field === 'position' && target.type === 'node' && source.type === 'node') return { ...target, lat: source.lat, lon: source.lon }
  return target
}

export interface Rebased {
  /** The server's copy with the fields the user changed. Its version is the server's. */
  element: OsmElement
  /** Fields the user changed that also changed on the server since the edit started. Empty when there is no conflict. */
  conflicts: Field[]
}

/**
 * Puts the user's change on top of the server's copy: every field the user changed (from `base` to `mine`) is
 * taken from `mine`, and every other field from `server`. A field the user changed that the server also changed is
 * a conflict; the user's value is still the one in `element`.
 */
export function rebase(base: OsmElement, mine: OsmElement, server: OsmElement): Rebased {
  let element = server
  const conflicts: Field[] = []
  for (const field of changedFields(base, mine)) {
    if (!sameField(base, server, field)) conflicts.push(field)
    element = withField(element, mine, field)
  }
  return { element, conflicts }
}
