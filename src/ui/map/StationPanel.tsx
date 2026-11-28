import type { Platform, Stop } from '@/core/data/geojson'
import { Panel } from '@/ui/components/Panel'
import { displayStopName } from '@/ui/format'

interface StationPanelProps {
  stop: Stop
  /** The platforms of the route that belong to this station. */
  platforms: Platform[]
  /** 1-based position of the station in the route. */
  position: number
  total: number
  onClose: () => void
}

/** The OSM type and id of a key such as "n123" or "w45". */
function osmRef(key: string): string {
  return `${key.startsWith('w') ? 'way' : 'node'} ${key.slice(1)}`
}

export function StationPanel({ stop, platforms, position, total, onClose }: StationPanelProps) {
  return (
    <Panel size="sm" aria-label={stop.name} className="absolute top-3 right-3 z-10 max-w-[calc(100%-24px)]">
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
        <span className="ui-overline">In this route</span>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
          <span>Stop position</span>
          <span className="ui-code text-ink-subtle">
            {osmRef(stop.key)} · role {stop.role ?? 'stop'}
          </span>
        </div>
        <span className="ui-overline mt-1">Platforms · {platforms.length}</span>
        {platforms.length === 0 && <p className="text-[12px] leading-4 text-ink-subtle">No platform in this route.</p>}
        {platforms.map((platform) => (
          <div key={platform.key} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
            <span className="min-w-0 truncate">{platform.name || 'Platform'}</span>
            <span className="ui-code shrink-0 text-ink-subtle">
              {osmRef(platform.key)} · role platform
            </span>
          </div>
        ))}
      </div>
    </Panel>
  )
}
