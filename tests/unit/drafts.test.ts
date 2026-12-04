import { describe, expect, it } from 'vitest'
import {
  applyEdit,
  canRedo,
  canUndo,
  discard,
  effectiveElement,
  emptyDrafts,
  outdatedBy,
  parseDrafts,
  pendingChanges,
  pendingElement,
  redo,
  undo,
} from '@/core/osm/drafts'
import type { OsmNode, OsmRelation, Tags } from '@/core/osm/model'

const relation = (id: number, tags: Tags, members: OsmRelation['members'] = [{ type: 'way', ref: 1, role: '' }]): OsmRelation => ({
  type: 'relation',
  id,
  version: 3,
  tags,
  members,
})
const server = relation(7, { name: 'A', ref: '1' })
const tagged = (tags: Tags) => ({ ...server, tags })
const other = relation(8, { x: '1' })

describe('drafts', () => {
  it('records the server copy as the base on the first edit', () => {
    const state = applyEdit(emptyDrafts(), server, tagged({ name: 'B', ref: '1' }), 'name', 'B')
    expect(state.base.r7).toEqual(server)
    expect(effectiveElement(state, 'r7')?.tags).toEqual({ name: 'B', ref: '1' })
    expect(pendingElement(state, server)?.tags).toEqual({ name: 'B', ref: '1' })
    expect(pendingChanges(state)).toMatchObject([{ key: 'r7', ref: { type: 'relation', id: 7 }, name: 'B', fields: ['tags'], diff: { changed: [{ key: 'name', from: 'A', to: 'B' }] } }])
  })

  it('ignores an edit that changes nothing', () => {
    const state = emptyDrafts()
    expect(applyEdit(state, server, { ...server }, 'name', 'A')).toBe(state)
  })

  it('joins consecutive edits of one field into one step, and separates other fields', () => {
    let state = applyEdit(emptyDrafts(), server, tagged({ name: 'B', ref: '1' }), 'name', 'B')
    state = applyEdit(state, server, tagged({ name: 'BC', ref: '1' }), 'name', 'BC')
    expect(state.done).toHaveLength(1)
    state = applyEdit(state, server, tagged({ name: 'BC', ref: '2' }), 'ref', 'BC')
    expect(state.done).toHaveLength(2)
    state = applyEdit(state, server, tagged({ name: 'BC', ref: '3' }), null, 'BC')
    state = applyEdit(state, server, tagged({ name: 'BC', ref: '4' }), null, 'BC')
    expect(state.done).toHaveLength(4)
  })

  it('drops a joined step that returns to where it started', () => {
    let state = applyEdit(emptyDrafts(), server, tagged({ name: 'B', ref: '1' }), 'name', 'B')
    state = applyEdit(state, server, server, 'name', 'A')
    expect(state.done).toHaveLength(0)
    expect(pendingChanges(state)).toEqual([])
  })

  it('undoes and redoes, and a new edit clears what could be redone', () => {
    let state = applyEdit(emptyDrafts(), server, tagged({ name: 'B', ref: '1' }), null, 'B')
    state = applyEdit(state, other, { ...other, tags: { x: '2' } }, null, 'R8')
    expect(canUndo(state)).toBe(true)
    const undone = undo(state)
    expect(undone.touched).toBe('r8')
    expect(effectiveElement(undone.state, 'r8')?.tags).toEqual({ x: '1' })
    expect(pendingChanges(undone.state).map((change) => change.key)).toEqual(['r7'])
    expect(canRedo(undone.state)).toBe(true)
    const redone = redo(undone.state)
    expect(redone.touched).toBe('r8')
    expect(effectiveElement(redone.state, 'r8')?.tags).toEqual({ x: '2' })
    const branched = applyEdit(undone.state, server, tagged({ name: 'C', ref: '1' }), null, 'C')
    expect(canRedo(branched)).toBe(false)
    expect(undo(emptyDrafts()).touched).toBeNull()
    expect(redo(emptyDrafts()).touched).toBeNull()
  })

  it('discards the edits of one object', () => {
    let state = applyEdit(emptyDrafts(), server, tagged({ name: 'B', ref: '1' }), null, 'B')
    state = applyEdit(state, other, { ...other, tags: { x: '2' } }, null, 'R8')
    state = discard(state, 'r7')
    expect(state.base.r7).toBeUndefined()
    expect(pendingChanges(state).map((change) => change.key)).toEqual(['r8'])
  })

  it('reads saved drafts and ignores damaged ones', () => {
    const state = applyEdit(emptyDrafts(), server, tagged({ name: 'B', ref: '1' }), null, 'B')
    expect(parseDrafts(JSON.stringify(state))).toEqual(state)
    expect(parseDrafts(null)).toEqual(emptyDrafts())
    expect(parseDrafts('{not json')).toEqual(emptyDrafts())
    expect(parseDrafts('{"base":1}')).toEqual(emptyDrafts())
  })

  it('reads drafts saved when edits were tag changes by relation id', () => {
    const old = { base: { 7: { name: 'A' } }, names: { 7: 'B' }, done: [{ relationId: 7, before: { name: 'A' }, after: { name: 'B' }, coalesce: 'name' }], undone: [] }
    const state = parseDrafts(JSON.stringify(old))
    expect(state.names).toEqual({ r7: 'B' })
    expect(pendingChanges(state)).toMatchObject([{ key: 'r7', fields: ['tags'], diff: { changed: [{ key: 'name', from: 'A', to: 'B' }] } }])
    // Only the tags are put on the server's copy: its members stay.
    expect(pendingElement(state, relation(7, { name: 'A' }))).toEqual(relation(7, { name: 'B' }))
  })

  it('edits any field of any object: members of a relation and the position of a node', () => {
    const node: OsmNode = { type: 'node', id: 5, version: 1, tags: {}, lat: 1, lon: 2 }
    let state = applyEdit(emptyDrafts(), node, { ...node, lat: 1.5 }, null, 'Node 5')
    const reordered = { ...server, members: [{ type: 'node' as const, ref: 5, role: 'stop' }, ...server.members] }
    state = applyEdit(state, server, reordered, null, 'A')
    expect(pendingChanges(state).map((change) => [change.key, change.fields])).toEqual([
      ['n5', ['position']],
      ['r7', ['members']],
    ])
    // The server's tags changed meanwhile: the member change is shown on top of them, and is not outdated by them.
    const newer = { ...server, version: 4, tags: { name: 'Z', ref: '1' } }
    expect(pendingElement(state, newer)).toEqual({ ...newer, members: reordered.members })
    expect(outdatedBy(state, newer)).toBe(false)
    expect(outdatedBy(state, { ...newer, members: [] })).toBe(true)
  })
})
