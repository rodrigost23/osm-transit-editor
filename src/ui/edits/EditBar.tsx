import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/ui/components/ui/button'
import { Panel } from '@/ui/components/Panel'
import { DiffList, UploadDialog } from './UploadDialog'
import type { Drafts } from './useDrafts'
import type { PendingChange } from '@/core/osm/drafts'

interface EditBarProps {
  drafts: Drafts
  /** Called after an upload, once the drafts are cleared, so the app can refresh its cached routes. */
  onUploaded: (changes: PendingChange[]) => void
  onReload: () => void
}

/** The edit counter with undo, redo, the list of pending edits, and the save button. Shown once there is something to undo or save. */
export function EditBar({ drafts, onUploaded, onReload }: EditBarProps) {
  const [listOpen, setListOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const count = drafts.pending.length
  if (count === 0 && !drafts.canUndo && !drafts.canRedo && !drafts.notice && !uploading) return null

  return (
    <div className="absolute top-3 left-1/2 z-20 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 flex-col items-center gap-1">
      <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-popover">
        <Button variant="ghost" size="sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!drafts.canUndo} onClick={drafts.undo} className="h-7 px-2">
          ↶
        </Button>
        <Button variant="ghost" size="sm" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!drafts.canRedo} onClick={drafts.redo} className="h-7 px-2">
          ↷
        </Button>
        <Button variant="ghost" size="sm" aria-expanded={listOpen} disabled={count === 0} onClick={() => setListOpen((open) => !open)} className="h-7 px-2">
          {count} edit{count === 1 ? '' : 's'}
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
      {listOpen && count > 0 && (
        <Panel size="md" aria-label="Pending edits" className="max-h-[60vh]">
          <ul className="min-h-0 flex-1 divide-y divide-border-subtle overflow-y-auto">
            {drafts.pending.map((change) => (
              <li key={change.relationId} className="space-y-1 px-4 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[13px] font-semibold">
                    {change.name} <span className="ui-code font-normal text-ink-subtle">relation {change.relationId}</span>
                  </p>
                  <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => drafts.discard(change.relationId)}>
                    Discard
                  </Button>
                </div>
                <DiffList diff={change.diff} />
              </li>
            ))}
          </ul>
          <footer className="flex justify-end border-t border-border-subtle px-4 py-2">
            <Button variant="danger" size="sm" onClick={drafts.discardAll}>
              Discard all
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
            onSaved={(changes) => {
              drafts.saved(changes.map((change) => change.relationId))
              onUploaded(changes)
            }}
            onReload={() => {
              setUploading(false)
              onReload()
            }}
          />,
          document.body,
        )}
    </div>
  )
}
