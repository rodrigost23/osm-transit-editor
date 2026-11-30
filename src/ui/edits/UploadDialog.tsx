import { useRef, useState } from 'react'
import { config } from '@/core/config'
import { loadToken } from '@/core/auth/storage'
import type { PendingChange } from '@/core/osm/drafts'
import { MAX_TAG_LENGTH, type TagDiff } from '@/core/osm/tags'
import { changesetLinks, ConflictError, OsmWriteError, uploadRelationEdits, type ConflictDetails, type UploadResult } from '@/core/osm/upload'
import { mergeFields, resolveTags } from '@/core/osm/merge'
import { browserStorage } from '@/ui/auth/browser-storage'
import { Button } from '@/ui/components/ui/button'
import { Panel } from '@/ui/components/Panel'

/** The editor's name and version, sent as created_by. */
const EDITOR_LABEL = `${config.editorName}/${config.editorVersion}`
/** Where the app runs, sent as the changeset's host tag. */
const host = () => `${window.location.origin}${import.meta.env.BASE_URL}`

export function DiffList({ diff }: { diff: TagDiff }) {
  return (
    <ul className="ui-code space-y-0.5 text-[12px] leading-4 break-all">
      {diff.added.map((tag) => (
        <li key={`a-${tag.key}`} className="text-success">
          + {tag.key}={tag.value}
        </li>
      ))}
      {diff.changed.map((tag) => (
        <li key={`c-${tag.key}`} className="text-warning">
          ~ {tag.key}: {tag.from} → {tag.to}
        </li>
      ))}
      {diff.removed.map((tag) => (
        <li key={`r-${tag.key}`} className="text-danger">
          − {tag.key}={tag.value}
        </li>
      ))}
    </ul>
  )
}

interface UploadDialogProps {
  changes: PendingChange[]
  onClose: () => void
  /** Called once the changes are saved on OpenStreetMap. */
  onSaved: (changes: PendingChange[], result: UploadResult) => void
  onReload: () => void
  /** Called with the tags to keep after the per-field choices, for the relation that conflicted. */
  onResolve: (relationId: number, tags: Record<string, string>, server: Record<string, string>) => void
}

/** Counts the tag edits across the pending relations, for the dialog title. */
const countEdits = (changes: PendingChange[]) =>
  changes.reduce((sum, change) => sum + change.diff.added.length + change.diff.changed.length + change.diff.removed.length, 0)

/** The confirm step. Nothing is sent until the Upload button is pressed, and the button stays disabled while the upload runs. */
export function UploadDialog({ changes, onClose, onSaved, onReload, onResolve }: UploadDialogProps) {
  const [comment, setComment] = useState('')
  const [source, setSource] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [result, setResult] = useState<UploadResult | null>(null)
  const [conflictInfo, setConflictInfo] = useState<ConflictDetails | null>(null)
  const [choices, setChoices] = useState<Record<string, 'mine' | 'theirs'>>({})
  const inFlight = useRef(false)

  const upload = async () => {
    if (inFlight.current || result || comment.trim() === '') return
    inFlight.current = true
    setRunning(true)
    setError(null)
    setConflict(false)
    try {
      const token = loadToken(browserStorage('localStorage'))
      if (!token) throw new OsmWriteError(401, 'Your OpenStreetMap login expired. Your edits are still here. Log in again (top right), then upload.')
      const outcome = await uploadRelationEdits(config.osmApiUrl, token, {
        edits: changes.map((change) => ({ relationId: change.relationId, baseTags: change.base, tags: change.tags })),
        comment,
        source,
        createdBy: EDITOR_LABEL,
        host: host(),
      })
      setResult(outcome)
      onSaved(changes, outcome)
    } catch (failure) {
      setConflict(failure instanceof ConflictError)
      setConflictInfo(failure instanceof ConflictError && failure.details ? failure.details : null)
      setChoices({})
      setError(failure instanceof OsmWriteError ? failure.message : 'The upload could not reach OpenStreetMap. Your edits are still here; try again.')
    } finally {
      inFlight.current = false
      setRunning(false)
    }
  }

  const canUpload = !running && comment.trim() !== '' && result === null
  const fields = conflictInfo ? mergeFields(conflictInfo.base, conflictInfo.mine, conflictInfo.server) : []
  const conflicts = fields.filter((field) => field.kind === 'conflict')
  const automatic = fields.filter((field) => field.kind === 'mine' || field.kind === 'theirs')
  const resolve = () => {
    if (!conflictInfo) return
    onResolve(conflictInfo.relationId, resolveTags(fields, choices), conflictInfo.server)
    setConflictInfo(null)
    setChoices({})
    setConflict(false)
    setError(null)
  }
  const show = (value: string | undefined) => (value === undefined ? '(removed)' : value === '' ? '(empty)' : value)

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-3" onKeyDown={(event) => event.key === 'Escape' && !running && onClose()}>
      <Panel size="md" role="dialog" aria-modal="true" aria-labelledby="upload-title" className="max-h-full">
        <header className="border-b border-border-subtle px-4 py-3">
          <h3 id="upload-title" className="text-[15px] leading-6 font-semibold">
            {result ? '✓ Saved to OpenStreetMap' : `Review ${countEdits(changes)} change${countEdits(changes) === 1 ? '' : 's'} in ${changes.length} relation${changes.length === 1 ? '' : 's'}`}
          </h3>
          <p className="text-[12px] text-ink-subtle">Saved to OpenStreetMap as one changeset.</p>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 text-[13px]">
          {result ? (
            <div className="space-y-2">
              <p>
                Changeset <span className="ui-code font-semibold">{result.changesetId}</span> · {changes.length} relation{changes.length === 1 ? '' : 's'} in one changeset.
              </p>
              {result.closeFailed && <p className="text-ink-muted">The changeset could not be closed now. OpenStreetMap closes it on its own later.</p>}
              <ul className="space-y-1">
                {changesetLinks(result.changesetId).map((link) => (
                  <li key={link.url}>
                    <a className="text-accent underline" href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {changes.map((change) => (
                  <div key={change.relationId}>
                    <p className="font-semibold">
                      {change.name} <span className="ui-code font-normal text-ink-subtle">relation {change.relationId}</span>
                    </p>
                    <DiffList diff={change.diff} />
                  </div>
                ))}
              </div>
              <label className="block space-y-1">
                <span className="font-semibold">Comment (required): what changed and why</span>
                <input
                  value={comment}
                  maxLength={MAX_TAG_LENGTH}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="What changed and why"
                  className="h-9 w-full rounded-md border border-border bg-surface px-2 focus-visible:outline-none focus-visible:shadow-focus"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Source (optional)</span>
                <input
                  value={source}
                  maxLength={MAX_TAG_LENGTH}
                  onChange={(event) => setSource(event.target.value)}
                  placeholder="For example: survey, official website"
                  className="h-9 w-full rounded-md border border-border bg-surface px-2 focus-visible:outline-none focus-visible:shadow-focus"
                />
              </label>
              <p className="text-ink-subtle">
                created_by: <span className="ui-code">{EDITOR_LABEL}</span>
                <br />
                host: <span className="ui-code break-all">{host()}</span>
              </p>
            </>
          )}
          <div aria-live="polite">
            {error && (
              <p className={error.startsWith('Your OpenStreetMap login expired') ? 'text-warning' : 'text-danger'} role="alert">
                {error}
              </p>
            )}
            {conflictInfo && (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <p className="font-semibold">Conflict in relation {conflictInfo.relationId}</p>
                {conflicts.length === 0 && <p className="text-ink-muted">No field conflicts. Continue to keep your edits with the server's other changes.</p>}
                {conflicts.map((field) => (
                  <fieldset key={field.key} className="space-y-1.5">
                    <legend className="text-ink-muted">
                      <span className="ui-code">{field.key}</span> changed on OpenStreetMap after you loaded it.
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(['mine', 'theirs'] as const).map((side) => {
                        const active = (choices[field.key] ?? 'mine') === side
                        return (
                          <button
                            key={side}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setChoices((previous) => ({ ...previous, [field.key]: side }))}
                            className={
                              active
                                ? 'rounded-md border-2 border-accent bg-accent-tint p-2 text-left'
                                : 'rounded-md border border-border-control p-2 text-left'
                            }
                          >
                            <span className="block text-[12px] text-ink-muted">{side === 'mine' ? 'Keep mine' : 'Use theirs'}</span>
                            <span className="ui-code break-all">{show(side === 'mine' ? field.mine : field.theirs)}</span>
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>
                ))}
                {automatic.length > 0 && (
                  <ul className="space-y-0.5 text-[12px] text-ink-muted">
                    {automatic.map((field) => (
                      <li key={field.key}>
                        <span className="ui-code">{field.key}</span>: {field.kind === 'theirs' ? 'changed on OpenStreetMap, taken' : 'no conflict, kept as edited'}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {conflict && !conflictInfo && (
              <p className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-ink-muted">Reloading drops your edits to the relations that changed on OpenStreetMap.</span>
                <Button variant="ghost" size="sm" onClick={onReload}>
                  Reload routes
                </Button>
              </p>
            )}
          </div>
        </div>

        <footer className="flex justify-end gap-2 border-t border-border-subtle px-4 py-3">
          {result ? (
            <Button variant="neutral" size="sm" onClick={onClose}>
              Close
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" disabled={running} onClick={onClose}>
                Cancel
              </Button>
              {conflictInfo ? (
                <Button variant="primary" size="sm" onClick={resolve}>
                  Continue to review
                </Button>
              ) : (
                <Button variant="primary" size="sm" disabled={!canUpload} aria-busy={running} onClick={() => void upload()}>
                  {running ? 'Uploading…' : 'Upload changes'}
                </Button>
              )}
            </>
          )}
        </footer>
      </Panel>
    </div>
  )
}
