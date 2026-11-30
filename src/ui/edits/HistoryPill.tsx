import { Button } from '@/ui/components/ui/button'
import type { Drafts } from './useDrafts'

interface HistoryPillProps {
  drafts: Drafts
  /** Whether the Changes view is open. The count button shows it as expanded. */
  changesOpen: boolean
  onToggleChanges: () => void
  onSave: () => void
}

/** The history pill at the top of the map: undo, redo, the change count that opens the Changes view, and Save. */
export function HistoryPill({ drafts, changesOpen, onToggleChanges, onSave }: HistoryPillProps) {
  const count = drafts.pending.length
  if (count === 0 && !drafts.canUndo && !drafts.canRedo && !drafts.notice) return null

  return (
    <div className="absolute top-3 left-1/2 z-20 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 flex-col items-center gap-1">
      <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-popover">
        <Button variant="ghost" size="sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!drafts.canUndo} onClick={drafts.undo} className="h-7 px-2">
          ↶
        </Button>
        <Button variant="ghost" size="sm" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!drafts.canRedo} onClick={drafts.redo} className="h-7 px-2">
          ↷
        </Button>
        <Button variant="ghost" size="sm" aria-expanded={changesOpen} disabled={count === 0} onClick={onToggleChanges} className="h-7 px-2">
          {count} change{count === 1 ? '' : 's'}
        </Button>
        <Button variant="primary" size="sm" disabled={count === 0} onClick={onSave} className="h-7">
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
  )
}
