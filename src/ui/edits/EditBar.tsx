import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/ui/components/ui/button'
import { Panel } from '@/ui/components/Panel'
import { DiffList, UploadDialog } from './UploadDialog'
import type { Drafts } from './useDrafts'
import type { PendingChange } from '@/core/osm/drafts'

interface EditBarProps {
  drafts: Drafts
  /** Called after an upload, once the drafts are cleared, with the new version of each relation, so the app can refresh its cached routes. */
  onUploaded: (changes: PendingChange[], versions: Record<number, number>) => void
  onReload: () => void
  /** Opens a pending edit's line on the map. */
  onGoTo: (relationId: number) => void
  /** Whether the Changes panel is open. The lines panel hides while it is. */
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The global history pill (undo, redo, change count, save) at the top, and the Changes panel in the left column that lists every pending edit. */
export function EditBar({ drafts, onUploaded, onReload, onGoTo, open: listOpen, onOpenChange }: EditBarProps) {
  const setListOpen = (next: boolean | ((open: boolean) => boolean)) => onOpenChange(typeof next === 'function' ? next(listOpen) : next)
  const [uploading, setUploading] = useState(false)
  const count = drafts.pending.length
  if (count === 0 && !drafts.canUndo && !drafts.canRedo && !drafts.notice && !uploading) return null

  return (
    <>
      <div className="absolute top-3 left-1/2 z-20 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 flex-col items-center gap-1">
        <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-popover">
          <Button variant="ghost" size="sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!drafts.canUndo} onClick={drafts.undo} className="h-7 px-2">
            ↶
          </Button>
          <Button variant="ghost" size="sm" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!drafts.canRedo} onClick={drafts.redo} className="h-7 px-2">
            ↷
          </Button>
          <Button variant="ghost" size="sm" aria-expanded={listOpen} disabled={count === 0} onClick={() => setListOpen((open) => !open)} className="h-7 px-2">
            {count} change{count === 1 ? '' : 's'}
          </Button>
          <Button variant="primary" size="sm" disabled={count === 0} onClick={() => setUploading(true)} className="h-7">
            Save
          </Button>
        </div>
        {drafts.notice && (
          <p className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-[12px] shadow-popover">
            {drafts.notice}
            <Button variant="ghost" size="sm" className="h-6 px-2" onClick={drafts.dismissNotice}>
              OK
            </Button>
          </p>
        )}
      </div>
      {listOpen && count > 0 && (
        <Panel size="md" aria-label="Changes" className="absolute top-16 left-3 z-20 max-h-[60vh] w-[260px]">
          <header className="flex items-center justify-between border-b border-border-subtle px-4 py-2">
            <h3 className="text-[13px] font-semibold">Changes ({count})</h3>
            <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => setListOpen(false)}>
              Close
            </Button>
          </header>
          <ul className="min-h-0 flex-1 divide-y divide-border-subtle overflow-y-auto">
            {drafts.pending.map((change) => (
              <li key={change.relationId} className="space-y-1 px-4 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[13px] font-semibold">
                    {change.name} <span className="ui-code font-normal text-ink-subtle">relation {change.relationId}</span>
                  </p>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => onGoTo(change.relationId)}>
                      Go to
                    </Button>
                    <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => drafts.discard(change.relationId)}>
                      Revert
                    </Button>
                  </div>
                </div>
                <DiffList diff={change.diff} />
              </li>
            ))}
          </ul>
          <footer className="flex items-center justify-between gap-2 border-t border-border-subtle px-4 py-2">
            <Button variant="danger" size="sm" onClick={drafts.discardAll}>
              Revert all
            </Button>
            <Button variant="primary" size="sm" onClick={() => setUploading(true)}>
              Review and save ({count})
            </Button>
          </footer>
        </Panel>
      )}
      {uploading &&
        // Portalled to the body: the bar's transform would otherwise trap the fixed overlay inside it.
        createPortal(
          <UploadDialog
            changes={drafts.pending}
            onClose={() => setUploading(false)}
            onSaved={(changes, result) => {
              drafts.saved(changes.map((change) => change.relationId))
              onUploaded(changes, result.versions)
            }}
            onReload={() => {
              setUploading(false)
              onReload()
            }}
            onResolve={(relationId, tags, server) => {
              // The conflicting relation restarts from the server's copy, so the kept tags are the new base.
              const change = drafts.pending.find((candidate) => candidate.relationId === relationId)
              drafts.discard(relationId)
              drafts.edit(relationId, server, tags, null, change?.name ?? `Relation ${relationId}`)
            }}
          />,
          document.body,
        )}
    </>
  )
}
