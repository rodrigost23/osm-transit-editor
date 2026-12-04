import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  applyEdit,
  discard as discardStep,
  emptyDrafts,
  outdatedBy,
  parseDrafts,
  pendingChanges,
  pendingElement,
  redo as redoStep,
  undo as undoStep,
  canRedo,
  canUndo,
  type DraftState,
  type PendingChange,
} from '@/core/osm/drafts'
import { keyOf, type OsmElement, type RefKey } from '@/core/osm/model'
import { browserStorage } from '@/ui/auth/browser-storage'

const DRAFTS_KEY = 'osm-transit-editor.drafts'

/** What the map needs to know about the edits: the objects to show, and a way to drop edits that the server outdated. */
export interface DraftView {
  /** The objects with pending edits. */
  keys: () => RefKey[]
  /** The copy of an object to show, given the server's copy: the server's copy with the edits on top. Undefined when it has none. */
  element: (server: OsmElement) => OsmElement | undefined
  /** Called with an object just loaded from the server. Drops its edits and returns true when the server changed what they change. */
  serverChanged: (server: OsmElement) => boolean
}

export interface Drafts {
  pending: PendingChange[]
  canUndo: boolean
  canRedo: boolean
  /** Why edits were dropped on their own, or null. */
  notice: string | null
  view: DraftView
  edit: (current: OsmElement, after: OsmElement, coalesce: string | null, name: string) => void
  undo: () => void
  redo: () => void
  discard: (key: RefKey) => void
  discardAll: () => void
  /** Forgets the edits of objects that were uploaded. */
  saved: (keys: RefKey[]) => void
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

/** The edit history. Every change is kept in the browser, so edits survive a reload. `show` redraws the routes that hold an object. */
export function useDrafts(show: (key: RefKey) => void): Drafts {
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
      if (result.touched !== null) showRef.current(result.touched)
    },
    [commit],
  )

  const view = useMemo<DraftView>(
    () => ({
      keys: () => Object.keys(current.current.base),
      element: (server) => pendingElement(current.current, server),
      serverChanged: (server) => {
        if (!outdatedBy(current.current, server)) return false
        const key = keyOf(server)
        const name = current.current.names[key] ?? `${server.type} ${server.id}`
        commit(discardStep(current.current, key))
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
    edit: (element, after, coalesce, name) => {
      const next = applyEdit(current.current, element, after, coalesce, name)
      if (next === current.current) return
      commit(next)
      showRef.current(keyOf(element))
    },
    undo: () => step(undoStep),
    redo: () => step(redoStep),
    discard: (key) => {
      commit(discardStep(current.current, key))
      showRef.current(key)
    },
    discardAll: () => {
      const keys = Object.keys(current.current.base)
      commit(emptyDrafts())
      for (const key of keys) showRef.current(key)
    },
    saved: (keys) => commit(keys.reduce(discardStep, current.current)),
    dismissNotice: () => setNotice(null),
  }
}
