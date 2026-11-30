import { describe, expect, it } from 'vitest'
import {
  applyEdit,
  canRedo,
  canUndo,
  discardRelation,
  effectiveTags,
  emptyDrafts,
  parseDrafts,
  pendingChanges,
  pendingTags,
  redo,
  undo,
} from '@/core/osm/drafts'

const server = { name: 'A', ref: '1' }

describe('drafts', () => {
  it('records the server tags as the base on the first edit', () => {
    const state = applyEdit(emptyDrafts(), 7, server, { name: 'B', ref: '1' }, 'name', 'B')
    expect(state.base[7]).toEqual(server)
    expect(effectiveTags(state, 7)).toEqual({ name: 'B', ref: '1' })
    expect(pendingTags(state, 7)).toEqual({ name: 'B', ref: '1' })
    expect(pendingChanges(state)).toMatchObject([{ relationId: 7, name: 'B', diff: { changed: [{ key: 'name', from: 'A', to: 'B' }] } }])
  })

  it('ignores an edit that changes nothing', () => {
    const state = emptyDrafts()
    expect(applyEdit(state, 7, server, { ...server }, 'name', 'A')).toBe(state)
  })

  it('joins consecutive edits of one field into one step, and separates other fields', () => {
    let state = applyEdit(emptyDrafts(), 7, server, { name: 'B', ref: '1' }, 'name', 'B')
    state = applyEdit(state, 7, server, { name: 'BC', ref: '1' }, 'name', 'BC')
    expect(state.done).toHaveLength(1)
    state = applyEdit(state, 7, server, { name: 'BC', ref: '2' }, 'ref', 'BC')
    expect(state.done).toHaveLength(2)
    state = applyEdit(state, 7, server, { name: 'BC', ref: '3' }, null, 'BC')
    state = applyEdit(state, 7, server, { name: 'BC', ref: '4' }, null, 'BC')
    expect(state.done).toHaveLength(4)
  })

  it('drops a joined step that returns to where it started', () => {
    let state = applyEdit(emptyDrafts(), 7, server, { name: 'B', ref: '1' }, 'name', 'B')
    state = applyEdit(state, 7, server, server, 'name', 'A')
    expect(state.done).toHaveLength(0)
    expect(pendingChanges(state)).toEqual([])
  })

  it('undoes and redoes, and a new edit clears what could be redone', () => {
    let state = applyEdit(emptyDrafts(), 7, server, { name: 'B', ref: '1' }, null, 'B')
    state = applyEdit(state, 8, { x: '1' }, { x: '2' }, null, 'R8')
    expect(canUndo(state)).toBe(true)
    const undone = undo(state)
    expect(undone.touched).toBe(8)
    expect(effectiveTags(undone.state, 8)).toEqual({ x: '1' })
    expect(pendingChanges(undone.state).map((change) => change.relationId)).toEqual([7])
    expect(canRedo(undone.state)).toBe(true)
    const redone = redo(undone.state)
    expect(redone.touched).toBe(8)
    expect(effectiveTags(redone.state, 8)).toEqual({ x: '2' })
    const branched = applyEdit(undone.state, 7, server, { name: 'C', ref: '1' }, null, 'C')
    expect(canRedo(branched)).toBe(false)
    expect(undo(emptyDrafts()).touched).toBeNull()
    expect(redo(emptyDrafts()).touched).toBeNull()
  })

  it('discards the edits of one relation', () => {
    let state = applyEdit(emptyDrafts(), 7, server, { name: 'B', ref: '1' }, null, 'B')
    state = applyEdit(state, 8, { x: '1' }, { x: '2' }, null, 'R8')
    state = discardRelation(state, 7)
    expect(state.base[7]).toBeUndefined()
    expect(pendingChanges(state).map((change) => change.relationId)).toEqual([8])
  })

  it('reads saved drafts and ignores damaged ones', () => {
    const state = applyEdit(emptyDrafts(), 7, server, { name: 'B', ref: '1' }, null, 'B')
    expect(parseDrafts(JSON.stringify(state))).toEqual(state)
    expect(parseDrafts(null)).toEqual(emptyDrafts())
    expect(parseDrafts('{not json')).toEqual(emptyDrafts())
    expect(parseDrafts('{"base":1}')).toEqual(emptyDrafts())
  })
})
