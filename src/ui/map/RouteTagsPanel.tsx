// The route's tag editor, on the right of the map. Every change is applied at once as an edit that can be undone.
// Logged-out users see the tags read-only.
import { useState } from 'react'
import type { RouteSource } from '@/core/data/geojson'
import { resolveColour } from '@/core/data/colour'
import { isColourKey, joinTags, MASTER_SET, missingRequired, ROUTE_SET, splitTags, withAutoTags, type FieldSet, type RouteField } from '@/core/osm/route-fields'
import { checkTags, entriesToTags, type TagEntry } from '@/core/osm/tags'
import { loadToken } from '@/core/auth/storage'
import { browserStorage } from '@/ui/auth/browser-storage'
import { Button } from '@/ui/components/ui/button'
import { Panel } from '@/ui/components/Panel'
import { cn } from '@/lib/utils'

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

interface TagsFormProps {
  id: number
  tags: Record<string, string>
  set: FieldSet
  loggedIn: boolean
  /** Added to the edit's name in the list of edits. */
  label: string
  /** Applies the tags to the relation as an edit. The same coalesce key joins consecutive edits into one undo step. */
  onEdit: (relationId: number, current: Record<string, string>, tags: Record<string, string>, coalesce: string | null, name: string) => void
}

/** The tags in a fixed order, so equal tags compare equal as text. */
const canon = (tags: Record<string, string>) => JSON.stringify(Object.entries(tags).sort(([a], [b]) => a.localeCompare(b)))

function TagsForm({ id, tags: current, set, loggedIn, label, onEdit }: TagsFormProps) {
  const [fields, setFields] = useState(() => splitTags(current, set).fields)
  const [rows, setRows] = useState<Row[]>(() => extraRows(splitTags(current, set).extra))
  const [syncedId, setSyncedId] = useState(id)
  // The tags this form last applied. The form only starts again when the tags change some other way, such as undo.
  const [applied, setApplied] = useState(() => canon(current))

  if (syncedId !== id || applied !== canon(current)) {
    const split = splitTags(current, set)
    setSyncedId(id)
    setApplied(canon(current))
    setFields(split.fields)
    setRows(extraRows(split.extra))
  }

  const entries = joinTags(fields, rows.map(({ key, value }) => ({ key, value })), set)
  const issues = checkTags(entries)
  const warnings = [...missingRequired(fields, set), ...issues.warnings]

  /** Shows the new form values and, unless a value is not allowed, applies them as an edit. */
  const change = (nextFields: Record<string, string>, nextRows: Row[], coalesce: string | null) => {
    setFields(nextFields)
    setRows(nextRows)
    const nextEntries = joinTags(nextFields, nextRows.map(({ key, value }) => ({ key, value })), set)
    if (checkTags(nextEntries).errors.length > 0) return
    const next = withAutoTags(entriesToTags(nextEntries), set)
    // Tags the line already has change nothing, so the form keeps what was typed.
    if (canon(next) !== canon(current)) setApplied(canon(next))
    onEdit(id, current, next, coalesce, `${next.name || next.ref || `Relation ${id}`}${label}`)
  }

  const setField = (key: string, value: string) => change({ ...fields, [key]: value }, rows, key)
  const update = (rowId: number, patch: Partial<TagEntry>) =>
    change(fields, rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)), `row:${rowId}`)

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
    <>
      {!loggedIn && (
        <p className="border-b border-border-subtle px-4 py-2 text-[13px] text-ink-muted">
          Log in with OpenStreetMap (top right) to edit these tags.
        </p>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {!loggedIn && (
          <table className="ui-code w-full table-fixed">
            <tbody>
              {Object.keys(current)
                .sort()
                .map((key) => (
                  <tr key={key} className="align-top">
                    <th className="w-2/5 py-0.5 pr-2 text-left font-semibold break-all">{key}</th>
                    <td className="py-0.5 break-all">
                      <span className="flex items-start gap-1.5">
                        {isColourKey(key) && <ColourSwatch value={current[key]} />}
                        <span>{current[key]}</span>
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}

        {loggedIn && (
          <>
            <section className="space-y-2">{set.fields.map(renderField)}</section>
            <section className="space-y-2">
              <h3 className="ui-overline">Additional tags</h3>
              {rows.map((row) => (
                <div key={row.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-1.5">
                  <input aria-label="Tag key" value={row.key} onChange={(event) => update(row.id, { key: event.target.value })} className={inputClass} />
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
                    onClick={() => change(fields, rows.filter((candidate) => candidate.id !== row.id), null)}
                    className="h-8 px-2"
                  >
                    ✕
                  </Button>
                </div>
              ))}
              <Button variant="neutral" size="sm" onClick={() => change(fields, [...rows, { id: ++lastRowId, key: '', value: '' }], null)}>
                Add tag
              </Button>
            </section>

            {(issues.errors.length > 0 || warnings.length > 0) && (
              <ul className="space-y-1 text-[12px] leading-4">
                {issues.errors.map((message) => (
                  <li key={message} className="text-danger">
                    {message} It is not applied until it is fixed.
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
    </>
  )
}

interface RouteTagsPanelProps {
  line: RouteSource
  /** Applies the tags to the relation as an edit. The same coalesce key joins consecutive edits into one undo step. */
  onEdit: (relationId: number, current: Record<string, string>, tags: Record<string, string>, coalesce: string | null, name: string) => void
}

/** The tags of the selected route and of its route_master, when it has one. */
export function RouteTagsPanel({ line, onEdit }: RouteTagsPanelProps) {
  const [loggedIn] = useState(() => loadToken(browserStorage('localStorage')) !== null)
  const [showMaster, setShowMaster] = useState(false)
  const master = line.master ?? null
  const onMaster = showMaster && master !== null
  return (
    <Panel size="md" aria-label="Route tags" className="absolute top-16 right-3 bottom-3 z-10 max-w-[calc(100%-24px)]">
      <header className="border-b border-border-subtle px-4 py-3">
        <h2 className="text-[15px] leading-6 font-semibold">{onMaster ? 'Route master tags' : 'Route tags'}</h2>
        <p className="ui-code truncate text-ink-subtle">relation {onMaster ? master.id : line.id}</p>
      </header>
      {master && (
        <div className="border-b border-border-subtle p-2">
          <div className="flex gap-0.5 rounded-lg bg-surface-sunken p-0.5" role="group" aria-label="Relation to edit">
            {[
              { label: 'Route', master: false },
              { label: 'Route master', master: true },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                aria-pressed={onMaster === tab.master}
                onClick={() => setShowMaster(tab.master)}
                className={cn(
                  'h-7 flex-1 cursor-pointer rounded-md border px-2 text-[12px] leading-4 font-medium focus-visible:outline-none focus-visible:shadow-focus',
                  onMaster === tab.master ? 'border-transparent bg-surface font-semibold text-ink shadow-control' : 'border-transparent text-ink-muted hover:text-ink',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {onMaster ? (
        <TagsForm key={master.id} id={master.id} tags={master.tags} set={MASTER_SET} loggedIn={loggedIn} label=" (master)" onEdit={onEdit} />
      ) : (
        <TagsForm key={line.id} id={line.id} tags={line.tags} set={ROUTE_SET} loggedIn={loggedIn} label="" onEdit={onEdit} />
      )}
    </Panel>
  )
}
