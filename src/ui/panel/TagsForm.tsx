// The tag form shared by the line panel's Tags and Edit line sections. Every change is applied at once as an edit that can be undone.
// Logged-out users see the tags read-only.
import { useState } from 'react'
import { resolveColour } from '@/core/data/colour'
import { isColourKey, joinTags, missingRequired, splitTags, withAutoTags, type FieldSet, type RouteField } from '@/core/osm/route-fields'
import type { OsmElement } from '@/core/osm/model'
import { checkTags, entriesToTags, type TagEntry } from '@/core/osm/tags'
import { Button } from '@/ui/components/ui/button'
import { inputClass } from '@/ui/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/components/ui/select'
import { cn } from '@/lib/utils'
import { Label } from '@/ui/components/ui/label'

// Radix Select items cannot be empty strings, so the empty choice uses a sentinel.
const NO_VALUE = '__none__'

interface Row extends TagEntry {
  /** Only for React keys. Not sent. */
  id: number
}

let lastRowId = 0

function extraRows(extra: TagEntry[]): Row[] {
  return extra.map((entry) => ({ id: ++lastRowId, ...entry }))
}

/** A small square showing the colour a tag holds, so it can be checked without reading the code. */
export function ColourSwatch({ value }: { value: string }) {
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

export interface TagsFormProps {
  /** Values already used on the line, offered as suggestions for a text field, by tag key. */
  suggestions?: Record<string, string[]>
  /** The tags on the server when this relation was first edited. Fields that differ are marked as changed. */
  base?: Record<string, string>
  /** The object whose tags are edited, as shown now. */
  element: OsmElement
  set: FieldSet
  loggedIn: boolean
  /** Added to the edit's name in the list of edits. */
  label: string
  /** Applies the edited copy of the object as an edit. The same coalesce key joins consecutive edits into one undo step. */
  onEdit: (current: OsmElement, after: OsmElement, coalesce: string | null, name: string) => void
}

/** The tags in a fixed order, so equal tags compare equal as text. */
const canon = (tags: Record<string, string>) => JSON.stringify(Object.entries(tags).sort(([a], [b]) => a.localeCompare(b)))

export function TagsForm({ element, base, set, loggedIn, label, onEdit, suggestions = {} }: TagsFormProps) {
  const { id, tags: current } = element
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
    onEdit(element, { ...element, tags: next }, coalesce, `${next.name || next.ref || `Relation ${id}`}${label}`)
  }

  const setField = (key: string, value: string) => change({ ...fields, [key]: value }, rows, key)
  const update = (rowId: number, patch: Partial<TagEntry>) =>
    change(fields, rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)), `row:${rowId}`)

  const renderField = (field: RouteField) => {
    const value = fields[field.key] ?? ''
    const id = `tag-${field.key}`
    const was = base?.[field.key]
    const changed = base !== undefined && (was ?? '') !== value
    return (
      <div key={field.key} className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2">
        <Label htmlFor={id} className="text-[12px] leading-4 font-semibold text-ink-muted" title={field.key}>
          {field.label}
          {field.required && <span className="text-danger"> *</span>}
        </Label>
        {field.kind === 'select' ? (
          <Select value={value || NO_VALUE} onValueChange={(next) => setField(field.key, next === NO_VALUE ? '' : next)}>
            <SelectTrigger id={id} className={cn(inputClass, 'ui-code', changed && 'border-dashed border-warning bg-warning-tint')}>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_VALUE}>—</SelectItem>
              {[...(field.options ?? []), ...(value && !field.options?.includes(value) ? [value] : [])].map((option) => (
                <SelectItem key={option} value={option} className="ui-code">
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <div className="flex items-center gap-1.5">
            <input
              id={id}
              value={value}
              placeholder={field.placeholder}
              list={suggestions[field.key] ? `${id}-options` : undefined}
              onChange={(event) => setField(field.key, event.target.value)}
              className={cn(inputClass, 'ui-code', changed && 'border-dashed border-warning bg-warning-tint')}
            />
            {suggestions[field.key] && (
              <datalist id={`${id}-options`}>
                {suggestions[field.key].map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            )}
          </div>
        )}
        {changed && (
          <p className="col-span-2 flex items-center justify-between gap-2 text-[11px] leading-4 text-warning">
            <span>~ modified · was {was || '—'}</span>
            <Button variant="ghost" size="sm" className="h-auto px-0 font-semibold underline" onClick={() => setField(field.key, was ?? '')}>
              Revert
            </Button>
          </p>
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
                  <input aria-label="Tag key" value={row.key} onChange={(event) => update(row.id, { key: event.target.value })} className={cn(inputClass, 'ui-code')} />
                  <div className="flex min-w-0 items-center gap-1.5">
                    {isColourKey(row.key.trim()) && <ColourSwatch value={row.value} />}
                    <input
                      aria-label={`Value of ${row.key || 'this tag'}`}
                      value={row.value}
                      onChange={(event) => update(row.id, { value: event.target.value })}
                      className={cn(inputClass, 'ui-code')}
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
