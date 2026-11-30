// The selected line on the right of the map: the line (route_master) on top with its Edit line section,
// the routes as tabs below, and Stations, Tags and Issues for the selected route.
import { useState } from 'react'
import { stationDetails, modeLabel, type RouteSource, type Stop } from '@/core/data/geojson'
import { lineColour, lineHeader } from '@/core/data/lines'
import { resolveColour } from '@/core/data/colour'
import { config } from '@/core/config'
import { MASTER_SET, ROUTE_SET } from '@/core/osm/route-fields'
import { checkTags, type TagEntry } from '@/core/osm/tags'
import { loadToken } from '@/core/auth/storage'
import { browserStorage } from '@/ui/auth/browser-storage'
import { directionLabel, displayLineName, displayStopName } from '@/ui/format'
import { Button } from '@/ui/components/ui/button'
import { Panel } from '@/ui/components/Panel'
import { LineBadge } from '@/ui/components/LineBadge'
import { NetworkLogo } from '@/ui/components/NetworkLogo'
import { ModeIcon } from '@/ui/components/ModeIcon'
import { ColourSwatch, TagsForm } from './TagsForm'
import { cn } from '@/lib/utils'

type Section = 'stations' | 'tags' | 'issues'

/** The OSM web page of an element, so its id can be opened and checked. */
const osmLink = (kind: string, id: number) => `${config.osmWebUrl.replace(/\/$/, '')}/${kind}/${id}`

/** Tags that the routes of a line usually share. Edited on the line, they can be applied to every route as well. */
const SHARED_KEYS = ['colour', 'network', 'operator']

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'stations', label: 'Stations' },
  { id: 'tags', label: 'Tags' },
  { id: 'issues', label: 'Issues' },
]

interface LinePanelProps {
  line: RouteSource
  /** Every route of the line, one per direction. */
  variants: RouteSource[]
  selectedStopKey: string | null
  onChooseVariant: (variant: RouteSource) => void
  onChooseStop: (stop: Stop) => void
  onBack: () => void
  /** The server's tags for a relation before its pending edits, or undefined. */
  baseOf: (relationId: number) => Record<string, string> | undefined
  /** Applies tags to a relation as an edit. The same coalesce key joins consecutive edits into one undo step. */
  onEdit: (relationId: number, current: Record<string, string>, tags: Record<string, string>, coalesce: string | null, name: string) => void
}

export function LinePanel({ line, variants, selectedStopKey, onChooseVariant, onChooseStop, onBack, baseOf, onEdit }: LinePanelProps) {
  const [section, setSection] = useState<Section>('stations')
  const [editingLine, setEditingLine] = useState(false)
  const [alsoRoutes, setAlsoRoutes] = useState(true)
  const [loggedIn] = useState(() => loadToken(browserStorage('localStorage')) !== null)
  const current = variants.find((variant) => variant.id === line.id) ?? line
  const header = lineHeader(line)
  const master = line.master ?? null
  const colour = lineColour(header)
  const stops = (current.stops ?? []).filter((stop) => stop.name)
  const entries: TagEntry[] = Object.entries(current.tags).map(([key, value]) => ({ key, value }))
  const issues = checkTags(entries)
  const colourValid = resolveColour(colour).valid
  // Network and operator values the line's routes already use, offered as suggestions.
  const suggestions = {
    network: [...new Set(variants.map((route) => route.tags.network).filter((value): value is string => Boolean(value)))],
    operator: [...new Set(variants.map((route) => route.tags.operator).filter((value): value is string => Boolean(value)))],
  }

  // A line edit that changes a shared tag is applied to each route too, when the box is ticked.
  const editLine: LinePanelProps['onEdit'] = (relationId, currentTags, tags, coalesce, name) => {
    onEdit(relationId, currentTags, tags, coalesce, name)
    if (!alsoRoutes || master === null || relationId !== master.id) return
    for (const route of variants) {
      const next = { ...route.tags }
      let changed = false
      for (const key of SHARED_KEYS) {
        if ((currentTags[key] ?? '') === (tags[key] ?? '')) continue
        changed = true
        if (tags[key] === undefined) delete next[key]
        else next[key] = tags[key]
      }
      if (changed) onEdit(route.id, route.tags, next, coalesce, name)
    }
  }

  return (
    <Panel size="lg" aria-label={displayLineName(header)} className="absolute top-3 bottom-3 left-3 z-10 flex w-[400px] max-w-[calc(100%-24px)] flex-col">
      <header className="flex items-start gap-3 border-b border-border-subtle px-4 py-3">
        <LineBadge colour={colour} reference={header.tags.ref || '?'} className="mt-0.5 min-w-7 text-[13px]" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] leading-6 font-semibold">{displayLineName(header)}</h2>
          <p className="ui-code truncate text-ink-subtle">
            {master ? (
              <>
                route_master{' '}
                <a className="text-accent underline" href={osmLink('relation', master.id)} target="_blank" rel="noopener noreferrer">
                  {master.id}
                </a>
              </>
            ) : (
              'No route_master'
            )}{' '}
            · {variants.length} route{variants.length === 1 ? '' : 's'}
          </p>
          <p className="flex items-center gap-1 text-caption leading-4 text-ink-subtle">
            <ModeIcon mode={header.tags.route ?? ''} className="flex-none" />
            <span>{modeLabel(current)}</span>
          </p>
        </div>
        <NetworkLogo tags={header.tags} size={24} className="mt-0.5 flex-none self-center object-contain" />
        <Button variant="ghost" size="sm" onClick={onBack}>
          ← Lines
        </Button>
      </header>

      <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-2">
        <span className="flex min-w-0 items-center gap-2 text-[12px] text-ink-muted">
          <ColourSwatch value={colourValid ? colour : ''} />
          <span className="ui-code">{colour}</span>
        </span>
        {master && (
          <Button variant="neutral" size="sm" aria-expanded={editingLine} onClick={() => setEditingLine((open) => !open)}>
            Edit line
          </Button>
        )}
      </div>
      {master && editingLine && (
        <div className="max-h-64 min-h-0 overflow-y-auto border-b border-border-subtle">
          <label className="flex items-center gap-2 px-4 pt-3 text-[12px] text-ink-muted">
            <input type="checkbox" checked={alsoRoutes} onChange={(event) => setAlsoRoutes(event.target.checked)} />
            Also apply to the {variants.length} route{variants.length === 1 ? '' : 's'}
          </label>
          <TagsForm key={master.id} id={master.id} tags={master.tags} base={baseOf(master.id)} set={MASTER_SET} loggedIn={loggedIn} label=" (master)" suggestions={suggestions} onEdit={editLine} />
        </div>
      )}

      <div className="flex gap-3 border-b border-border-subtle px-4" role="tablist" aria-label="Routes">
        {variants.map((variant) => {
          const active = variant.id === current.id
          return (
            <button
              key={variant.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChooseVariant(variant)}
              className={cn(
                'min-w-0 max-w-full cursor-pointer truncate border-b-2 py-2 text-[12px] leading-4 font-semibold focus-visible:outline-none focus-visible:shadow-focus',
                active ? 'border-accent text-accent' : 'border-transparent text-ink-muted hover:text-ink',
              )}
            >
              {directionLabel(variant)}
            </button>
          )
        })}
      </div>

      <p className="ui-code px-4 pt-3 text-[11px] leading-4 text-ink-subtle">
        Route{' '}
        <a className="text-accent underline" href={osmLink('relation', current.id)} target="_blank" rel="noopener noreferrer">
          {current.id}
        </a>
      </p>
      <div className="px-4 pt-2 pb-2">
        <div className="flex gap-0.5 rounded-lg bg-surface-sunken p-0.5" role="group" aria-label="Route sections">
          {SECTIONS.map((item) => {
            const active = section === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSection(item.id)}
                className={cn(
                  'h-7 flex-1 cursor-pointer rounded-md border px-2 text-[12px] leading-4 font-medium focus-visible:outline-none focus-visible:shadow-focus',
                  active ? 'border-transparent bg-surface font-semibold text-ink shadow-control' : 'border-transparent text-ink-muted hover:text-ink',
                )}
              >
                {item.label}
                {item.id === 'issues' && issues.errors.length + issues.warnings.length > 0 ? ` (${issues.errors.length + issues.warnings.length})` : ''}
              </button>
            )
          })}
        </div>
      </div>

      {section === 'stations' && (
        <>
          <div className="px-4 pb-2">
            <span className="ui-overline">Stations in route order</span>
            <span className="ui-code float-right text-ink-subtle">{stops.length}</span>
          </div>
          {stops.length === 0 && <p className="px-4 pb-4 text-[13px] text-ink-subtle">No stations loaded for this direction.</p>}
          <ol className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {stops.map((stop, index) => {
              const active = stop.key === selectedStopKey
              const kind = stop.key.startsWith('w') ? 'way' : 'node'
              const details = stationDetails(variants, current, stop)
              const platformCount = details.platforms.length
              return (
                <li key={stop.key}>
                  <button
                    type="button"
                    onClick={() => onChooseStop(stop)}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md border px-2 py-1.5 text-left transition-colors duration-120 ease-out focus-visible:outline-none focus-visible:shadow-focus',
                      active ? 'border-accent bg-accent-tint' : 'border-transparent hover:bg-surface-hover',
                    )}
                  >
                    <span className="ui-code w-6 text-right text-ink-subtle">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold" title={stop.name}>
                        {displayStopName(stop.name)}
                      </span>
                      <span className="ui-code block truncate text-ink-subtle">
                        {kind} {stop.key.slice(1)}
                        {stop.role && stop.role !== 'stop' ? ` · ${stop.role}` : ''}
                      </span>
                      <span className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] leading-4">
                        <span className="rounded border border-border px-1.5 text-ink-muted">
                          {details.otherStops.length > 0 ? 'both routes' : 'this route'}
                        </span>
                        <span className={cn('rounded px-1.5', platformCount > 0 ? 'bg-accent-tint font-semibold text-accent' : 'text-ink-subtle')}>
                          {platformCount > 0 ? `${platformCount} platform${platformCount > 1 ? 's' : ''}` : 'no platform on the map'}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </>
      )}

      {section === 'tags' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <TagsForm key={current.id} id={current.id} tags={current.tags} base={baseOf(current.id)} set={ROUTE_SET} loggedIn={loggedIn} label="" suggestions={suggestions} onEdit={onEdit} />
        </div>
      )}

      {section === 'issues' && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-[13px]">
          {issues.errors.length + issues.warnings.length === 0 ? (
            <p className="text-ink-muted">No issues found in this route's tags.</p>
          ) : (
            <ul className="space-y-1 text-[12px] leading-4">
              {issues.errors.map((message) => (
                <li key={message} className="text-danger">
                  {message}
                </li>
              ))}
              {issues.warnings.map((message) => (
                <li key={message} className="text-ink-muted">
                  {message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  )
}
