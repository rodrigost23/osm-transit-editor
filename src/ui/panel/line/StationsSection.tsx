import { stationDetails } from '@/core/data/geojson'
import { parseRefKey } from '@/core/osm/model'
import { stopAreaOf, type RouteSource, type Stop } from '@/core/data/route'
import { displayStopName } from '@/ui/format'
import { cn } from '@/lib/utils'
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
            <li key={stop.key}>
              <button
                type="button"
                onClick={() => onChooseStop(stop)}
                className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md border border-transparent px-2 py-1.5 text-left transition-colors duration-120 ease-out hover:bg-surface-hover focus-visible:outline-none focus-visible:shadow-focus"
              >
                <span className="ui-code w-6 text-right text-ink-subtle">{index + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold" title={stop.name}>
                    {displayStopName(stop.name)}
                  </span>
                  {area?.name && <span className="block truncate text-[11px] text-ink-muted">{area.name}</span>}
                  <span className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] leading-4">
                    <span className="rounded border border-border px-1.5 text-ink-muted">{details.otherStops.length > 0 ? 'both routes' : 'this route'}</span>
                    <span className={cn('rounded px-1.5', platformCount > 0 ? 'bg-accent-tint font-semibold text-accent' : 'text-ink-subtle')}>
                      {platformCount > 0 ? `${platformCount} platform${platformCount > 1 ? 's' : ''}` : 'no platform on the map'}
                    </span>
                  </span>
                </span>
              </button>
              <div className="pb-1.5 pl-11 text-[11px]">
                {ref && <OsmId type={ref.type} id={ref.id} />}
                {stop.role && stop.role !== 'stop' && <span className="ui-code text-ink-subtle"> · {stop.role}</span>}
                <RawTags tags={tagsOfKey(current, stop.key)} />
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
