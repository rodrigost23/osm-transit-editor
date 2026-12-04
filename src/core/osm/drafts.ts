// Pending edits to OSM objects, kept locally until they are uploaded. Every edit can be undone and redone.
// An edit holds whole copies of the object, so any field can be edited: tags, members, way nodes or position.
import { changedFields, rebase, type Field } from './changes'
import { keyOf, parseRefKey, type OsmElement, type OsmRef, type RefKey, type Tags } from './model'
import { tagDiff, type TagDiff } from './tags'

export type { Tags } from './model'

/** One step of the history: an object before and after a change. */
export interface Edit {
  key: RefKey
  before: OsmElement
  after: OsmElement
  /** Edits in a row with the same object and coalesce key (for example typing in one field) are one step. */
  coalesce: string | null
}

export interface DraftState {
  /** Each edited object as it was on the server when it was first edited. */
  base: Record<RefKey, OsmElement>
  /** A name to show in the list of edits. */
  names: Record<RefKey, string>
  done: Edit[]
  undone: Edit[]
}

export interface PendingChange {
  key: RefKey
  ref: OsmRef
  name: string
  base: OsmElement
  element: OsmElement
  /** The fields that differ from the base. */
  fields: Field[]
  /** The tag changes, shown in the list of edits. */
  diff: TagDiff
}

export const emptyDrafts = (): DraftState => ({ base: {}, names: {}, done: [], undone: [] })

/** The object as edited now: the result of its last edit, or the base when it has none (or all are undone). */
export function effectiveElement(state: DraftState, key: RefKey): OsmElement | undefined {
  for (let index = state.done.length - 1; index >= 0; index--) {
    if (state.done[index].key === key) return state.done[index].after
  }
  return state.base[key]
}

/**
 * The name shown for a relation, read from its own tags so it stays right for old saved drafts too.
 * Only a route_master gets the "(master)" suffix.
 */
export function relationName(tags: Tags, relationId: number): string {
  const name = tags.name || tags.ref || `Relation ${relationId}`
  return tags.type === 'route_master' ? `${name} (master)` : name
}

/** The name shown for any object. */
export function elementName(element: OsmElement): string {
  if (element.type === 'relation') return relationName(element.tags, element.id)
  return element.tags.name || element.tags.ref || `${element.type === 'node' ? 'Node' : 'Way'} ${element.id}`
}

/** The objects that differ from the server's copy, in key order. */
export function pendingChanges(state: DraftState): PendingChange[] {
  return Object.keys(state.base)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .flatMap((key) => {
      const base = state.base[key]
      const element = effectiveElement(state, key) ?? base
      const fields = changedFields(base, element)
      const ref = parseRefKey(key)
      if (fields.length === 0 || !ref) return []
      return [{ key, ref, name: elementName(element), base, element, fields, diff: tagDiff(base.tags, element.tags) }]
    })
}

/** The fields any edit of the object touches, done or undone. */
function editedFields(state: DraftState, key: RefKey): Set<Field> {
  const fields = new Set<Field>()
  for (const edit of [...state.done, ...state.undone]) if (edit.key === key) for (const field of changedFields(edit.before, edit.after)) fields.add(field)
  return fields
}

/**
 * The copy of an object to show, given the server's copy: the server's copy with the user's changes on top.
 * Undefined when the object has no pending change.
 */
export function pendingElement(state: DraftState, server: OsmElement): OsmElement | undefined {
  const key = keyOf(server)
  const base = state.base[key]
  const mine = effectiveElement(state, key)
  if (!base || !mine || changedFields(base, mine).length === 0) return undefined
  return rebase(base, mine, server).element
}

/** True when the server's copy changed, since the edits started, a field the edits touch. The edits are then outdated. */
export function outdatedBy(state: DraftState, server: OsmElement): boolean {
  const key = keyOf(server)
  const base = state.base[key]
  if (!base) return false
  const edited = editedFields(state, key)
  return changedFields(base, server).some((field) => edited.has(field))
}

/**
 * Applies a change to an object. `current` is the object as shown now, used as the base on its first edit.
 * A change that leaves the object as it is adds nothing.
 */
export function applyEdit(state: DraftState, current: OsmElement, after: OsmElement, coalesce: string | null, name: string): DraftState {
  const key = keyOf(current)
  const before = effectiveElement(state, key) ?? current
  if (changedFields(before, after).length === 0) return state
  const base = state.base[key] ? state.base : { ...state.base, [key]: before }
  const names = { ...state.names, [key]: name }
  const last = state.done.at(-1)
  if (last && state.undone.length === 0 && coalesce !== null && last.key === key && last.coalesce === coalesce) {
    const merged: Edit = { ...last, after }
    return { base, names, undone: [], done: [...state.done.slice(0, -1), ...(changedFields(merged.before, merged.after).length === 0 ? [] : [merged])] }
  }
  return { base, names, undone: [], done: [...state.done, { key, before, after, coalesce }] }
}

/** Undoes the last step. `touched` is the object to redraw. */
export function undo(state: DraftState): { state: DraftState; touched: RefKey | null } {
  const last = state.done.at(-1)
  if (!last) return { state, touched: null }
  return { state: { ...state, done: state.done.slice(0, -1), undone: [...state.undone, last] }, touched: last.key }
}

export function redo(state: DraftState): { state: DraftState; touched: RefKey | null } {
  const next = state.undone.at(-1)
  if (!next) return { state, touched: null }
  return { state: { ...state, undone: state.undone.slice(0, -1), done: [...state.done, next] }, touched: next.key }
}

/** Drops every edit of an object, done or undone, and forgets its base. */
export function discard(state: DraftState, key: RefKey): DraftState {
  const { [key]: _base, ...base } = state.base
  const { [key]: _name, ...names } = state.names
  return {
    base,
    names,
    done: state.done.filter((edit) => edit.key !== key),
    undone: state.undone.filter((edit) => edit.key !== key),
  }
}

export function canUndo(state: DraftState): boolean {
  return state.done.length > 0
}

export function canRedo(state: DraftState): boolean {
  return state.undone.length > 0
}

/** A relation with only its tags known, for drafts saved before edits held whole objects. Only its tags are ever compared. */
const tagsOnly = (id: number, tags: Tags): OsmElement => ({ type: 'relation', id, tags, members: [] })

/** Drafts saved before edits held whole objects: tag edits of relations, by relation id. */
function fromTagDrafts(value: { base: Record<string, Tags>; names?: Record<string, string>; done: unknown[]; undone: unknown[] }): DraftState {
  const key = (id: string | number) => `r${id}`
  const edit = (old: unknown): Edit[] => {
    const step = old as { relationId?: number; before?: Tags; after?: Tags; coalesce?: string | null }
    if (typeof step.relationId !== 'number' || !step.before || !step.after) return []
    return [{ key: key(step.relationId), before: tagsOnly(step.relationId, step.before), after: tagsOnly(step.relationId, step.after), coalesce: step.coalesce ?? null }]
  }
  return {
    base: Object.fromEntries(Object.entries(value.base).map(([id, tags]) => [key(id), tagsOnly(Number(id), tags)])),
    names: Object.fromEntries(Object.entries(value.names ?? {}).map(([id, name]) => [key(id), name])),
    done: value.done.flatMap(edit),
    undone: value.undone.flatMap(edit),
  }
}

/** Reads saved drafts, including drafts saved by older versions. Anything that is not the expected shape gives an empty state. */
export function parseDrafts(text: string | null): DraftState {
  if (!text) return emptyDrafts()
  try {
    const value = JSON.parse(text) as Partial<DraftState>
    if (!value || typeof value.base !== 'object' || !value.base || !Array.isArray(value.done) || !Array.isArray(value.undone)) return emptyDrafts()
    const bases = Object.values(value.base) as unknown[]
    const old = bases.some((base) => !(base as Partial<OsmElement>)?.type)
    if (old) return fromTagDrafts(value as never)
    return { base: value.base, names: value.names ?? {}, done: value.done, undone: value.undone }
  } catch {
    // Fall through: damaged data is treated as no drafts.
  }
  return emptyDrafts()
}
