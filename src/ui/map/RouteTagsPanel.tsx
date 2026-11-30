// The route's tag editor, on the right of the map. Logged-out users see the tags read-only.
import { useRef, useState } from 'react'
import type { RouteSource } from '@/core/data/geojson'
import { resolveColour } from '@/core/data/colour'
import { isColourKey, joinTags, missingRequired, ROUTE_FIELDS, splitTags, type RouteField } from '@/core/osm/route-fields'
import { checkTags, diffSize, entriesToTags, MAX_TAG_LENGTH, tagDiff, type TagDiff, type TagEntry } from '@/core/osm/tags'
import { changesetLinks, ConflictError, OsmWriteError, uploadRelationTags, type UploadResult } from '@/core/osm/upload'
import { config } from '@/core/config'
import { loadToken } from '@/core/auth/storage'
import { browserStorage } from '@/ui/auth/browser-storage'
import { Button } from '@/ui/components/ui/button'
import { Panel } from '@/ui/components/Panel'
import { cn } from '@/lib/utils'

/** The editor's name and version, sent as created_by. */
const EDITOR_LABEL = `${config.editorName} ${config.editorVersion}`

interface Row extends TagEntry {
  /** Only for React keys. Not sent. */
  id: number
}

let lastRowId = 0

function extraRows(extra: TagEntry[]): Row[] {
  return extra.map((entry) => ({ id: ++lastRowId, ...entry }))
}

const inputClass =
  'ui-code h-8 min-w-0 w-full rounded-md border border-border bg-surface px-2 focus-visible:outline-none focus-visible:shadow-focus'

/** A small square showing the colour a tag holds, so it can be checked without reading the code. */
function ColourSwatch({ value }: { value: string }) {
  const { colour, valid } = resolveColour(value)
  const empty = value.trim() === ''
  return (
    <span
      role="img"
      aria-label={empty ? 'No colour' : valid ? `Colour ${colour}` : 'Not a valid colour'}
      title={empty ? 'No colour' : valid ? colour : 'Not a valid colour'}
      className={cn('size-5 flex-none rounded border border-border', (empty || !valid) && 'bg-surface-sunken')}
      style={empty || !valid ? undefined : { backgroundColor: colour }}
    />
  )
}

interface RouteTagsPanelProps {
  line: RouteSource
  /** Called after the upload, with the tags now on the server. */
  onSaved: (id: number, tags: Record<string, string>) => void
  /** Reloads the lines on the map, so the route comes back from the server. */
  onReload: () => void
}

export function RouteTagsPanel({ line, onSaved, onReload }: RouteTagsPanelProps) {
  const syncKey = `${line.id}:${JSON.stringify(line.tags)}`
  const [fields, setFields] = useState(() => splitTags(line.tags).fields)
  const [rows, setRows] = useState<Row[]>(() => extraRows(splitTags(line.tags).extra))
  const [syncedKey, setSyncedKey] = useState(syncKey)
  const [loggedIn] = useState(() => loadToken(browserStorage('localStorage')) !== null)
  const [dialogOpen, setDialogOpen] = useState(false)

  // The editor starts again from the tags whenever they change, for example after an upload or a reload.
  if (syncedKey !== syncKey) {
    const split = splitTags(line.tags)
    setSyncedKey(syncKey)
    setFields(split.fields)
    setRows(extraRows(split.extra))
  }

  const entries = joinTags(fields, rows.map(({ key, value }) => ({ key, value })))
  const issues = checkTags(entries)
  const warnings = [...missingRequired(fields), ...issues.warnings]
  const next = entriesToTags(entries)
  const diff = tagDiff(line.tags, next)
  const changes = diffSize(diff)

  const setField = (key: string, value: string) => setFields((current) => ({ ...current, [key]: value }))
  const update = (id: number, patch: Partial<TagEntry>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)))

  const renderField = (field: RouteField) => {
    const value = fields[field.key] ?? ''
    const id = `tag-${field.key}`
    return (
      <div key={field.key} className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2">
        <label htmlFor={id} className="text-[12px] leading-4 font-semibold text-ink-muted" title={field.key}>
          {field.label}
          {field.required && <span className="text-danger"> *</span>}
        </label>
        {field.kind === 'select' ? (
          <select id={id} value={value} onChange={(event) => setField(field.key, event.target.value)} className={inputClass}>
            <option value="">—</option>
            {[...(field.options ?? []), ...(value && !field.options?.includes(value) ? [value] : [])].map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center gap-1.5">
            {field.kind === 'colour' && <ColourSwatch value={value} />}
            <input
              id={id}
              value={value}
              placeholder={field.placeholder}
              onChange={(event) => setField(field.key, event.target.value)}
              className={inputClass}
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <Panel size="md" aria-label="Route tags" className="absolute top-16 right-3 bottom-3 z-10 max-w-[calc(100%-24px)]">
      <header className="border-b border-border-subtle px-4 py-3">
        <h2 className="text-[15px] leading-6 font-semibold">Route tags</h2>
        <p className="ui-code truncate text-ink-subtle">relation {line.id}</p>
      </header>

      {!loggedIn && (
        <p className="border-b border-border-subtle px-4 py-2 text-[13px] text-ink-muted">
          Log in with OpenStreetMap (top right) to edit these tags.
        </p>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {!loggedIn && (
          <table className="ui-code w-full table-fixed">
            <tbody>
              {Object.keys(line.tags)
                .sort()
                .map((key) => (
                  <tr key={key} className="align-top">
                    <th className="w-2/5 py-0.5 pr-2 text-left font-semibold break-all">{key}</th>
                    <td className="py-0.5 break-all">
                      <span className="flex items-start gap-1.5">
                        {isColourKey(key) && <ColourSwatch value={line.tags[key]} />}
                        <span>{line.tags[key]}</span>
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}

        {loggedIn && (
          <>
            <section className="space-y-2">
              <h3 className="ui-overline">Required</h3>
              {ROUTE_FIELDS.filter((field) => field.required).map(renderField)}
            </section>
            <section className="space-y-2">
              <h3 className="ui-overline">Recommended</h3>
              {ROUTE_FIELDS.filter((field) => !field.required).map(renderField)}
            </section>
            <section className="space-y-2">
              <h3 className="ui-overline">Additional tags</h3>
              {rows.map((row) => (
                <div key={row.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-1.5">
                  <input
                    aria-label="Tag key"
                    value={row.key}
                    onChange={(event) => update(row.id, { key: event.target.value })}
                    className={inputClass}
                  />
                  <div className="flex min-w-0 items-center gap-1.5">
                    {isColourKey(row.key.trim()) && <ColourSwatch value={row.value} />}
                    <input
                      aria-label={`Value of ${row.key || 'this tag'}`}
                      value={row.value}
                      onChange={(event) => update(row.id, { value: event.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove ${row.key || 'this tag'}`}
                    onClick={() => setRows((current) => current.filter((candidate) => candidate.id !== row.id))}
                    className="h-8 px-2"
                  >
                    ✕
                  </Button>
                </div>
              ))}
              <Button variant="neutral" size="sm" onClick={() => setRows((current) => [...current, { id: ++lastRowId, key: '', value: '' }])}>
                Add tag
              </Button>
            </section>

            {(issues.errors.length > 0 || warnings.length > 0) && (
              <ul className="space-y-1 text-[12px] leading-4">
                {issues.errors.map((message) => (
                  <li key={message} className="text-danger">
                    {message}
                  </li>
                ))}
                {warnings.map((message) => (
                  <li key={message} className="text-ink-muted">
                    {message}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {loggedIn && (
        <footer className="flex items-center justify-between gap-2 border-t border-border-subtle px-4 py-3">
          <span className="text-[12px] text-ink-subtle">{changes === 0 ? 'No changes' : `${changes} change${changes > 1 ? 's' : ''}`}</span>
          <Button variant="primary" size="sm" disabled={changes === 0 || issues.errors.length > 0} onClick={() => setDialogOpen(true)}>
            Review and upload
          </Button>
        </footer>
      )}

      {dialogOpen && (
        <UploadDialog
          relationId={line.id}
          baseTags={line.tags}
          tags={next}
          diff={diff}
          onClose={() => setDialogOpen(false)}
          onSaved={() => onSaved(line.id, next)}
          onReload={onReload}
        />
      )}
    </Panel>
  )
}

interface UploadDialogProps {
  relationId: number
  baseTags: Record<string, string>
  tags: Record<string, string>
  diff: TagDiff
  onClose: () => void
  onSaved: () => void
  onReload: () => void
}

/** The confirm step. Nothing is sent until the Upload button is pressed, and the button stays disabled while the upload runs. */
function UploadDialog({ relationId, baseTags, tags, diff, onClose, onSaved, onReload }: UploadDialogProps) {
  const [comment, setComment] = useState('')
  const [source, setSource] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [result, setResult] = useState<UploadResult | null>(null)
  const inFlight = useRef(false)

  const upload = async () => {
    if (inFlight.current || result || comment.trim() === '') return
    inFlight.current = true
    setRunning(true)
    setError(null)
    setConflict(false)
    try {
      const token = loadToken(browserStorage('localStorage'))
      if (!token) throw new OsmWriteError(401, 'Log in again before saving.')
      const outcome = await uploadRelationTags(config.osmApiUrl, token, { relationId, baseTags, tags, comment, source, createdBy: EDITOR_LABEL })
      setResult(outcome)
      onSaved()
    } catch (failure) {
      setConflict(failure instanceof ConflictError)
      setError(failure instanceof OsmWriteError ? failure.message : 'The upload could not reach OpenStreetMap. Your edits are still here; try again.')
    } finally {
      inFlight.current = false
      setRunning(false)
    }
  }

  const canUpload = !running && comment.trim() !== '' && result === null

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-3" onKeyDown={(event) => event.key === 'Escape' && !running && onClose()}>
      <Panel size="md" role="dialog" aria-modal="true" aria-labelledby="upload-title" className="max-h-full">
        <header className="border-b border-border-subtle px-4 py-3">
          <h3 id="upload-title" className="text-[15px] leading-6 font-semibold">
            {result ? 'Changes saved' : 'Upload changes'}
          </h3>
          <p className="ui-code text-ink-subtle">relation {relationId}</p>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 text-[13px]">
          {result ? (
            <div className="space-y-2">
              <p>
                Saved in changeset <span className="ui-code font-semibold">{result.changesetId}</span>, which is now at version {result.version} of the
                relation.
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
              <DiffList diff={diff} />
              <label className="block space-y-1">
                <span className="font-semibold">Changeset comment (required)</span>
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
              </p>
            </>
          )}
          <div aria-live="polite">
            {error && <p className="text-danger">{error}</p>}
            {conflict && (
              <p className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-ink-muted">Reloading replaces the editor&apos;s tags with the current ones.</span>
                <Button variant="ghost" size="sm" onClick={onReload}>
                  Reload route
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
              <Button variant="primary" size="sm" disabled={!canUpload} aria-busy={running} onClick={() => void upload()}>
                {running ? 'Uploading…' : 'Upload'}
              </Button>
            </>
          )}
        </footer>
      </Panel>
    </div>
  )
}

function DiffList({ diff }: { diff: TagDiff }) {
  return (
    <ul className="ui-code max-h-40 space-y-0.5 overflow-y-auto text-[12px] leading-4 break-all">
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
