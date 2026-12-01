// Pending tag edits for relations, kept locally until they are uploaded. Every edit can be undone and redone.
import { diffSize, tagDiff, tagsEqual, type TagDiff } from './tags'

export type Tags = Record<string, string>

/** One step of the history: the tags of a relation before and after a change. */
export interface Edit {
  relationId: number
  before: Tags
  after: Tags
  /** Edits in a row with the same relation and key (for example typing in one field) are one step. */
  coalesce: string | null
}

export interface DraftState {
  /** The tags on the server when each relation was first edited. */
  base: Record<number, Tags>
  /** A name to show in the list of edits. */
  names: Record<number, string>
  done: Edit[]
  undone: Edit[]
}

export interface PendingChange {
  relationId: number
  name: string
  base: Tags
  tags: Tags
  diff: TagDiff
}

export const emptyDrafts = (): DraftState => ({ base: {}, names: {}, done: [], undone: [] })

/** The tags a relation has now: the result of its last edit, or the base when it has none (or all are undone). */
export function effectiveTags(state: DraftState, relationId: number): Tags | undefined {
  for (let index = state.done.length - 1; index >= 0; index--) {
    if (state.done[index].relationId === relationId) return state.done[index].after
  }
  return state.base[relationId]
}

/**
 * The name shown for a relation, read from its own tags so it stays right for old saved drafts too.
 * Only a route_master gets the "(master)" suffix.
 */
export function relationName(tags: Tags, relationId: number): string {
  const name = tags.name || tags.ref || `Relation ${relationId}`
  return tags.type === 'route_master' ? `${name} (master)` : name
}

/** The relations whose tags differ from the server's, in id order. */
export function pendingChanges(state: DraftState): PendingChange[] {
  return Object.keys(state.base)
    .map(Number)
    .sort((a, b) => a - b)
    .flatMap((relationId) => {
      const base = state.base[relationId]
      const tags = effectiveTags(state, relationId) ?? base
      const diff = tagDiff(base, tags)
      return diffSize(diff) === 0 ? [] : [{ relationId, name: relationName(tags, relationId), base, tags, diff }]
    })
}

/** The tags to draw for a relation with pending changes, or undefined when it has none. */
export function pendingTags(state: DraftState, relationId: number): Tags | undefined {
  const base = state.base[relationId]
  if (!base) return undefined
  const tags = effectiveTags(state, relationId) ?? base
  return tagsEqual(base, tags) ? undefined : tags
}

/**
 * Applies a change to a relation. `current` is the relation's tags as shown now, used as the base on its first edit.
 * A change that leaves the tags as they are adds nothing.
 */
export function applyEdit(state: DraftState, relationId: number, current: Tags, after: Tags, coalesce: string | null, name: string): DraftState {
  const before = effectiveTags(state, relationId) ?? current
  if (tagsEqual(before, after)) return state
  const base = state.base[relationId] ? state.base : { ...state.base, [relationId]: before }
  const names = { ...state.names, [relationId]: name }
  const last = state.done.at(-1)
  if (last && state.undone.length === 0 && coalesce !== null && last.relationId === relationId && last.coalesce === coalesce) {
    const merged: Edit = { ...last, after }
    return { base, names, undone: [], done: [...state.done.slice(0, -1), ...(tagsEqual(merged.before, merged.after) ? [] : [merged])] }
  }
  return { base, names, undone: [], done: [...state.done, { relationId, before, after, coalesce }] }
}

/** Undoes the last step. `touched` is the relation to redraw. */
export function undo(state: DraftState): { state: DraftState; touched: number | null } {
  const last = state.done.at(-1)
  if (!last) return { state, touched: null }
  return { state: { ...state, done: state.done.slice(0, -1), undone: [...state.undone, last] }, touched: last.relationId }
}

export function redo(state: DraftState): { state: DraftState; touched: number | null } {
  const next = state.undone.at(-1)
  if (!next) return { state, touched: null }
  return { state: { ...state, undone: state.undone.slice(0, -1), done: [...state.done, next] }, touched: next.relationId }
}

/** Drops every edit of a relation, done or undone, and forgets its base. */
export function discardRelation(state: DraftState, relationId: number): DraftState {
  const { [relationId]: _base, ...base } = state.base
  const { [relationId]: _name, ...names } = state.names
  return {
    base,
    names,
    done: state.done.filter((edit) => edit.relationId !== relationId),
    undone: state.undone.filter((edit) => edit.relationId !== relationId),
  }
}

export function canUndo(state: DraftState): boolean {
  return state.done.length > 0
}

export function canRedo(state: DraftState): boolean {
  return state.undone.length > 0
}

/** Reads saved drafts. Anything that is not the expected shape gives an empty state. */
export function parseDrafts(text: string | null): DraftState {
  if (!text) return emptyDrafts()
  try {
    const value = JSON.parse(text) as Partial<DraftState>
    if (value && typeof value.base === 'object' && value.base && Array.isArray(value.done) && Array.isArray(value.undone)) {
      return { base: value.base, names: value.names ?? {}, done: value.done, undone: value.undone }
    }
  } catch {
    // Fall through: damaged data is treated as no drafts.
  }
  return emptyDrafts()
}
