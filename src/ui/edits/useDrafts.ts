import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  applyEdit,
  discardRelation,
  effectiveTags,
  emptyDrafts,
  parseDrafts,
  pendingChanges,
  pendingTags,
  redo as redoStep,
  undo as undoStep,
  canRedo,
  canUndo,
  type DraftState,
  type PendingChange,
  type Tags,
} from '@/core/osm/drafts'
import { tagsEqual } from '@/core/osm/tags'
import { browserStorage } from '@/ui/auth/browser-storage'

const DRAFTS_KEY = 'osm-transit-editor.drafts'

/** What the map needs to know about the edits: the tags to show, and a way to drop edits that the server outdated. */
export interface DraftView {
  /** The tags to show for a relation with pending changes, or undefined. */
  tags: (relationId: number) => Tags | undefined
  /** Called with the tags just loaded from the server. Drops the relation's edits and returns true when they differ from the edit's base. */
  serverChanged: (relationId: number, serverTags: Tags) => boolean
}

export interface Drafts {
  pending: PendingChange[]
  canUndo: boolean
  canRedo: boolean
  /** Why edits were dropped on their own, or null. */
  notice: string | null
  view: DraftView
  edit: (relationId: number, current: Tags, after: Tags, coalesce: string | null, name: string) => void
  undo: () => void
  redo: () => void
  discard: (relationId: number) => void
  discardAll: () => void
  /** Forgets the edits of relations that were uploaded. */
  saved: (relationIds: number[]) => void
  dismissNotice: () => void
}

function load(): DraftState {
  try {
    return parseDrafts(browserStorage('localStorage').getItem(DRAFTS_KEY))
  } catch {
    return emptyDrafts()
  }
}

function save(state: DraftState): void {
  try {
    const store = browserStorage('localStorage')
    if (state.done.length === 0 && state.undone.length === 0) store.removeItem(DRAFTS_KEY)
    else store.setItem(DRAFTS_KEY, JSON.stringify(state))
  } catch {
    // Edits stay in memory when storage is blocked or full.
  }
}

/** The edit history. Every change is kept in the browser, so edits survive a reload. `show` draws a relation's tags on the map. */
export function useDrafts(show: (relationId: number, tags: Tags) => void): Drafts {
  const [state, setState] = useState<DraftState>(load)
  const [notice, setNotice] = useState<string | null>(null)
  const current = useRef(state)
  const showRef = useRef(show)
  useEffect(() => {
    showRef.current = show
  })

  const commit = useCallback((next: DraftState) => {
    current.current = next
    setState(next)
    save(next)
  }, [])

  const step = useCallback(
    (run: typeof undoStep) => {
      const result = run(current.current)
      commit(result.state)
      if (result.touched !== null) {
        const tags = effectiveTags(result.state, result.touched)
        if (tags) showRef.current(result.touched, tags)
      }
    },
    [commit],
  )

  const view = useMemo<DraftView>(
    () => ({
      tags: (relationId) => pendingTags(current.current, relationId),
      serverChanged: (relationId, serverTags) => {
        const base = current.current.base[relationId]
        if (!base || tagsEqual(base, serverTags)) return false
        const name = current.current.names[relationId] ?? `relation ${relationId}`
        commit(discardRelation(current.current, relationId))
        setNotice(`Your edits to ${name} were dropped because it changed on OpenStreetMap.`)
        return true
      },
    }),
    [commit],
  )

  return {
    pending: pendingChanges(state),
    canUndo: canUndo(state),
    canRedo: canRedo(state),
    notice,
    view,
    edit: (relationId, tags, after, coalesce, name) => {
      const next = applyEdit(current.current, relationId, tags, after, coalesce, name)
      if (next === current.current) return
      commit(next)
      const shown = effectiveTags(next, relationId)
      if (shown) showRef.current(relationId, shown)
    },
    undo: () => step(undoStep),
    redo: () => step(redoStep),
    discard: (relationId) => {
      const base = current.current.base[relationId]
      commit(discardRelation(current.current, relationId))
      if (base) showRef.current(relationId, base)
    },
    discardAll: () => {
      for (const [id, base] of Object.entries(current.current.base)) showRef.current(Number(id), base)
      commit(emptyDrafts())
    },
    saved: (relationIds) => commit(relationIds.reduce(discardRelation, current.current)),
    dismissNotice: () => setNotice(null),
  }
}
