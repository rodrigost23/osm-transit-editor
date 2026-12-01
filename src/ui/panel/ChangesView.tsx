import type { PendingChange } from '@/core/osm/drafts'
import { Button } from '@/ui/components/ui/button'
import { DiffList } from '@/ui/edits/UploadDialog'
import { PanelShell } from './PanelShell'
import { PanelHeader } from './PanelHeader'
import { PanelBody } from './PanelBody'

export interface ChangesViewProps {
  pending: PendingChange[]
  onBack: () => void
  /** Opens a pending edit's line on the map. */
  onGoTo: (relationId: number) => void
  onRevert: (relationId: number) => void
  onRevertAll: () => void
  onReview: () => void
}

/** The Changes view of the left column: every pending edit, with revert and the save action. */
export function ChangesView({ pending, onBack, onGoTo, onRevert, onRevertAll, onReview }: ChangesViewProps) {
  const count = pending.length
  return (
    <PanelShell
      label="Changes"
      header={<PanelHeader back={{ label: 'Back', onClick: onBack }} title={`Changes (${count})`} />}
      footer={
        <footer className="flex flex-none items-center justify-between gap-2 border-t border-border-subtle px-4 py-2">
          <Button variant="danger" size="sm" onClick={onRevertAll}>
            Revert all
          </Button>
          <Button variant="primary" size="sm" onClick={onReview}>
            Review and save ({count})
          </Button>
        </footer>
      }
    >
      <PanelBody flush>
        <ul className="divide-y divide-border-subtle">
          {pending.map((change) => (
            <li key={change.relationId} className="space-y-1 px-4 py-2">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-[13px] font-semibold">
                  <span className="truncate">{change.name}</span>{' '}
                  <span className="ui-code font-normal whitespace-nowrap text-ink-subtle">relation {change.relationId}</span>
                </p>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => onGoTo(change.relationId)}>
                    Go to
                  </Button>
                  <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => onRevert(change.relationId)}>
                    Revert
                  </Button>
                </div>
              </div>
              <DiffList diff={change.diff} />
            </li>
          ))}
        </ul>
      </PanelBody>
    </PanelShell>
  )
}
