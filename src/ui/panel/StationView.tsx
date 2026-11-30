import type { Platform, Stop, StationDetails } from '@/core/data/geojson'
import { directionLabel, displayStopName } from '@/ui/format'
import { PanelShell } from './PanelShell'
import { PanelHeader } from './PanelHeader'
import { PanelBody } from './PanelBody'
import { KeyValueRow } from './KeyValueRow'

export interface StationViewProps {
  stop: Stop
  /** The stops and platforms of the station in each route of its line. */
  details: StationDetails
  /** 1-based position of the station in the route. */
  position: number
  total: number
  lineName: string
  onBack: () => void
}

/** The OSM type and id of a key such as "n123" or "w45". */
function osmRef(key: string): string {
  return `${key.startsWith('w') ? 'way' : 'node'} ${key.slice(1)}`
}

function platformRow(platform: Platform, note: string, dashed = false) {
  return <KeyValueRow key={platform.key} label={platform.name || 'Platform, no name'} value={`${osmRef(platform.key)} · ${note}`} dashed={dashed} />
}

/** The station view of the left column: its stop in each route of the line and its platforms. */
export function StationView({ stop, details, position, total, lineName, onBack }: StationViewProps) {
  return (
    <PanelShell
      label={displayStopName(stop.name)}
      header={<PanelHeader back={{ label: lineName, onClick: onBack }} title={displayStopName(stop.name)} subtitle={`Station ${position} of ${total}`} />}
    >
      <PanelBody className="space-y-5">
        <div className="space-y-2">
          <span className="ui-overline">Stops</span>
          <KeyValueRow label="Stop for this route" value={`${osmRef(stop.key)} · role ${stop.role ?? 'stop'}`} />
          {details.otherStops.map(({ route, stop: other }) => (
            <KeyValueRow
              key={route.id}
              label={`Stop for ${directionLabel(route)}`}
              value={`${osmRef(other.key)} · role ${other.role ?? 'stop'}`}
              dashed
            />
          ))}
          {details.otherStops.length === 0 && <p className="text-caption text-ink-subtle">The other route does not serve this station.</p>}
        </div>
        <div className="space-y-2">
          <span className="ui-overline">Platforms · {details.platforms.length}</span>
          {details.platforms.length === 0 && <p className="text-caption text-ink-subtle">No platform in this route.</p>}
          {details.platforms.map((platform) => platformRow(platform, 'linked to this route'))}
        </div>
        {details.otherPlatforms.length > 0 && (
          <div className="space-y-2">
            <span className="ui-overline">Platforms of the other route</span>
            {details.otherPlatforms.map(({ route, platform }) =>
              platformRow(platform, `other route · ${directionLabel(route)}`, true),
            )}
          </div>
        )}
      </PanelBody>
    </PanelShell>
  )
}
