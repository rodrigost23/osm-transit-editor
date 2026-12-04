import { MapIcon } from '@/ui/map-icons/MapIcon'
import type { MapItemKind } from '@/ui/map-icons/item-kind'
import type { OsmRef } from '@/core/osm/model'
import { PanelHeader } from '@/ui/panel/PanelHeader'
import { OsmId } from '@/ui/panel/OsmId'

export interface ObjectHeaderProps {
  kind: MapItemKind
  kindLabel: string
  name: string
  osmRef?: OsmRef
  role?: string
  backLabel: string
  onBack: () => void
}

/** The top of an object page: its marker, kind, name, role in the route when there is one, and its OSM id. */
export function ObjectHeader({ kind, kindLabel, name, osmRef, role, backLabel, onBack }: ObjectHeaderProps) {
  return (
    <PanelHeader
      back={{ label: backLabel, onClick: onBack }}
      leading={<MapIcon kind={kind} />}
      title={name}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>{kindLabel}</span>
          {role && role !== 'stop' && <span className="ui-code text-caption rounded-sm border border-border px-1.5 text-ink-muted">{role}</span>}
          {osmRef && <OsmId type={osmRef.type} id={osmRef.id} />}
        </span>
      }
    />
  )
}
