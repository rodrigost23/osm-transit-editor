import { stationDetails } from '@/core/data/geojson'
import { parseRefKey } from '@/core/osm/model'
import { stopAreaOf, type RouteSource, type Stop } from '@/core/data/route'
import { displayStopName } from '@/ui/format'
import { cn } from '@/lib/utils'
import { ObjectRow } from '@/ui/objects/ObjectRow'
import { PanelMessage } from '../PanelMessage'
import { OsmId } from '../OsmId'
import { RawTags } from '../RawTags'
import { tagsOfKey } from '../raw-tags'

export interface StationsSectionProps {
  stops: Stop[]
  variants: RouteSource[]
  current: RouteSource
  onChooseStop: (stop: Stop) => void
}

/** The stops of the selected route in order. Choosing one opens it. */
export function StationsSection({ stops, variants, current, onChooseStop }: StationsSectionProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-2">
        <span className="ui-overline">Stops</span>
        <span className="ui-code float-right text-ink-subtle">{stops.length}</span>
      </div>
      {stops.length === 0 && <PanelMessage>No stops loaded for this direction.</PanelMessage>}
      <ol className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {stops.map((stop, index) => {
          const ref = parseRefKey(stop.key)
          const details = stationDetails(variants, current, stop)
          const platformCount = details.platforms.length
          const area = stopAreaOf(current, stop.key)
          return (
            <ObjectRow
              key={stop.key}
              icon={<span className="ui-code text-ink-subtle">{index + 1}</span>}
              onSelect={() => onChooseStop(stop)}
              name={<span className="block truncate font-semibold" title={stop.name}>{displayStopName(stop.name)}</span>}
              caption={area?.name ? <span className="block truncate text-[11px] text-ink-muted">{area.name}</span> : undefined}
              footer={
                <>
                  {ref && <OsmId type={ref.type} id={ref.id} />}
                  {stop.role && stop.role !== 'stop' && <span className="ui-code text-ink-subtle"> · {stop.role}</span>}
                  <RawTags tags={tagsOfKey(current, stop.key)} />
                </>
              }
            >
              <span className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] leading-4">
                <span className="rounded border border-border px-1.5 text-ink-muted">{details.otherStops.length > 0 ? 'both routes' : 'this route'}</span>
                <span className={cn('rounded px-1.5', platformCount > 0 ? 'bg-accent-tint font-semibold text-accent' : 'text-ink-subtle')}>
                  {platformCount > 0 ? `${platformCount} platform${platformCount > 1 ? 's' : ''}` : 'no platform on the map'}
                </span>
              </span>
            </ObjectRow>
          )
        })}
      </ol>
    </div>
  )
}
