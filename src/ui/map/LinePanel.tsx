import { stationDetails, type RouteSource, type Stop } from '@/core/data/geojson'
import { lineColour, lineHeader } from '@/core/data/lines'
import { directionLabel, displayLineName, displayStopName } from '@/ui/format'
import { modeLabel } from '@/core/data/geojson'
import { useState } from 'react'
import { Button } from '@/ui/components/ui/button'
import { Panel } from '@/ui/components/Panel'
import { LineBadge } from '@/ui/components/LineBadge'
import { NetworkLogo } from '@/ui/components/NetworkLogo'
import { ModeIcon } from '@/ui/components/ModeIcon'
import { cn } from '@/lib/utils'

interface LinePanelProps {
  line: RouteSource
  /** Every route of the line, one per direction. */
  variants: RouteSource[]
  selectedStopKey: string | null
  onChooseVariant: (variant: RouteSource) => void
  onChooseStop: (stop: Stop) => void
  onBack: () => void
}

/** A key/value table of OSM tags. Long values wrap, so the panel never scrolls sideways. */
function TagTable({ tags }: { tags: Record<string, string> }) {
  const entries = Object.entries(tags).sort(([a], [b]) => a.localeCompare(b))
  if (entries.length === 0) return <p className="text-xs text-ink-subtle">No tags.</p>
  return (
    <table className="ui-code w-full table-fixed">
      <tbody>
        {entries.map(([key, value]) => (
          <tr key={key} className="align-top">
            <th className="w-2/5 py-0.5 pr-2 text-left font-semibold break-all">{key}</th>
            <td className="py-0.5 break-all">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function LinePanel({ line, variants, selectedStopKey, onChooseVariant, onChooseStop, onBack }: LinePanelProps) {
  const [showDetails, setShowDetails] = useState(false)
  const current = variants.find((variant) => variant.id === line.id) ?? line
  const header = lineHeader(line)
  const stops = (current.stops ?? []).filter((stop) => stop.name)
  return (
    <Panel size="lg" aria-label={displayLineName(header)} className="absolute top-3 bottom-3 left-3 z-10 max-w-[calc(100%-24px)]">
      <header className="flex items-start gap-3 border-b border-border-subtle px-4 py-3">
        <LineBadge colour={lineColour(header)} reference={header.tags.ref || '?'} className="mt-0.5 min-w-7 text-[13px]" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] leading-6 font-semibold">{displayLineName(header)}</h2>
          <p className="ui-code truncate text-ink-subtle">
            {header.tags.operator ? `${header.tags.operator} · ` : ''}relation {current.id}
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
      {variants.length > 1 && (
        <div className="flex gap-1 border-b border-border-subtle p-2">
          <div className="flex w-full gap-0.5 rounded-lg bg-surface-sunken p-0.5" role="group" aria-label="Direction">
          {variants.map((variant) => {
            const active = variant.id === current.id
            return (
              <button
                key={variant.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChooseVariant(variant)}
                className={cn(
                  'h-7 flex-1 cursor-pointer truncate rounded-md border px-2 text-[12px] leading-4 font-medium transition-colors duration-120 ease-out focus-visible:outline-none focus-visible:shadow-focus',
                  active
                    ? 'border-transparent bg-surface font-semibold text-ink shadow-control'
                    : 'border-transparent text-ink-muted hover:text-ink',
                )}
              >
                {directionLabel(variant)}
              </button>
            )
          })}
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
        <span className="ui-overline">Stations in route order</span>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[12px] text-ink-muted"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((open) => !open)}
          >
            Details
          </Button>
          <span className="ui-code text-ink-subtle">{stops.length}</span>
        </div>
      </div>
      {showDetails && (
        <div className="max-h-56 min-w-0 space-y-3 overflow-y-auto border-b border-border-subtle px-4 pb-3">
          {line.master && (
            <section>
              <h3 className="ui-overline mb-1">Route master (relation {line.master.id})</h3>
              <TagTable tags={line.master.tags} />
            </section>
          )}
          <section>
            <h3 className="ui-overline mb-1">Route (relation {current.id})</h3>
            <TagTable tags={current.tags} />
          </section>
        </div>
      )}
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
    </Panel>
  )
}
