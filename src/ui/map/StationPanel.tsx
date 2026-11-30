import type { Platform, Stop, StationDetails } from '@/core/data/geojson'
import { Panel } from '@/ui/components/Panel'
import { directionLabel, displayStopName } from '@/ui/format'

interface StationPanelProps {
  stop: Stop
  /** The stops and platforms of the station in each route of its line. */
  details: StationDetails
  /** 1-based position of the station in the route. */
  position: number
  total: number
  onClose: () => void
}

/** The OSM type and id of a key such as "n123" or "w45". */
function osmRef(key: string): string {
  return `${key.startsWith('w') ? 'way' : 'node'} ${key.slice(1)}`
}

/** A platform row. Platforms of the other route are dashed, as they are not linked to this route. */
function PlatformRow({ platform, note, dashed = false }: { platform: Platform; note: string; dashed?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${dashed ? 'border-dashed border-border-subtle text-ink-muted' : 'border-border bg-surface'}`}>
      <span className="min-w-0 truncate">{platform.name || 'Platform, no name'}</span>
      <span className="ui-code shrink-0 text-right text-ink-subtle">
        {osmRef(platform.key)} · {note}
      </span>
    </div>
  )
}

export function StationPanel({ stop, details, position, total, onClose }: StationPanelProps) {
  const otherPlatforms = details.otherPlatforms
  return (
    <Panel size="sm" aria-label={stop.name} className="absolute top-3 left-3 z-10 w-[400px] max-w-[calc(100%-24px)]">
      <div className="flex items-start gap-2 px-4 pt-3 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] leading-6 font-semibold">{displayStopName(stop.name)}</h2>
          <p className="text-[12px] leading-4 text-ink-subtle">Station {position} of {total}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mt-1 -mr-1 h-7 w-7 cursor-pointer rounded-md text-lg leading-none text-ink-muted hover:bg-surface-hover focus-visible:outline-none focus-visible:shadow-focus"
        >
          ×
        </button>
      </div>
      <div className="grid gap-2 border-t border-border-subtle px-4 py-3">
        <span className="ui-overline">Stops</span>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
          <span>Stop for this route</span>
          <span className="ui-code text-ink-subtle">
            {osmRef(stop.key)} · role {stop.role ?? 'stop'}
          </span>
        </div>
        {details.otherStops.map(({ route, stop: other }) => (
          <div key={route.id} className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border-subtle px-3 py-2">
            <span className="min-w-0 truncate text-ink-muted">Stop for {directionLabel(route)}</span>
            <span className="ui-code shrink-0 text-ink-subtle">
              {osmRef(other.key)} · role {other.role ?? 'stop'}
            </span>
          </div>
        ))}
        {details.otherStops.length === 0 && <p className="text-[12px] leading-4 text-ink-subtle">The other route does not serve this station.</p>}

        <span className="ui-overline mt-1">Platforms · {details.platforms.length}</span>
        {details.platforms.length === 0 && <p className="text-[12px] leading-4 text-ink-subtle">No platform in this route.</p>}
        {details.platforms.map((platform) => (
          <PlatformRow key={platform.key} platform={platform} note="linked to this route" />
        ))}

        {otherPlatforms.length > 0 && (
          <>
            <span className="ui-overline mt-1">Platforms of the other route</span>
            {otherPlatforms.map(({ route, platform }) => (
              <PlatformRow key={`${route.id}-${platform.key}`} platform={platform} note={`other route · ${directionLabel(route)}`} dashed />
            ))}
          </>
        )}
      </div>
    </Panel>
  )
}
