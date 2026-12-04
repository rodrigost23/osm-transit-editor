// The page of one selected OSM object in the left column. The same page for any object; the "In this route" block
// shows only when the page was opened from a route.
import type { ReactNode } from 'react'
import type { RouteSource } from '@/core/data/route'

import { ObjectRow } from './ObjectRow'
import type { RefKey } from '@/core/osm/model'
import { routeLabel } from '@/ui/format'
import { PanelShell } from '@/ui/panel/PanelShell'
import { PanelBody } from '@/ui/panel/PanelBody'
import { PanelMessage } from '@/ui/panel/PanelMessage'
import { ObjectHeader } from './ObjectHeader'
import { FieldList } from './FieldList'
import { TagList } from './TagList'
import { fieldRows } from './presets'
import type { ObjectInfo } from './object-info'
import { MapIcon } from '@/ui/map-icons/MapIcon'

export interface ObjectViewProps {
  info: ObjectInfo
  /** The selected route the page was opened from, or null when the object was opened on its own. */
  context: RouteSource | null
  backLabel: string
  onBack: () => void
  /** Opens a route of the "Used by" list, with this object as its page. */
  onOpenRoute: (route: RouteSource, key: RefKey) => void
  /** Opens a member of a stop_area. */
  onSelectObject?: (key: RefKey) => void
  /** The member row under the pointer, so the map can light it; null when none. */
  onHoverObject?: (key: RefKey | null) => void
}

function Heading({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <h3 className="text-caption flex items-baseline pt-1 font-semibold tracking-wide text-ink-subtle uppercase">
      {children}
      {note && <span className="ml-auto font-normal tracking-normal normal-case">{note}</span>}
    </h3>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-[120px] shrink-0 text-ink-muted">{label}</span>
      <span className="min-w-0 flex-1 break-words">{children}</span>
    </div>
  )
}

export function ObjectView({ info, context, backLabel, onBack, onOpenRoute, onSelectObject, onHoverObject }: ObjectViewProps) {
  const routes = info.usedBy.map((usage) => usage.route)
  const place = info.inRoute
  return (
    <PanelShell
      label={info.name}
      header={<ObjectHeader kind={info.kind} kindLabel={info.kindLabel} name={info.name} osmRef={info.ref} role={place?.role} backLabel={backLabel} onBack={onBack} />}
    >
      <PanelBody className="space-y-3 text-[13px]">
        {place && (
          <section className="space-y-2">
            <Heading>In this route</Heading>
            <div className="space-y-1 rounded-lg border border-accent px-2.5 py-2">
              <Line label="Role">{place.role}</Line>
              {place.position !== undefined && place.total !== undefined && <Line label="Stop">{`${place.position} of ${place.total}`}</Line>}
              {place.previous && <Line label="Previous stop">{place.previous}</Line>}
              {place.next && <Line label="Next stop">{place.next}</Line>}
            </div>
          </section>
        )}

        {info.members ? (
          <section className="space-y-2">
            <Heading>Members</Heading>
            {info.members.length === 0 ? (
              <PanelMessage>This stop area has no members.</PanelMessage>
            ) : (
              <ul className="overflow-hidden rounded-lg border border-border">
                {info.members.map((member) => (
                  <ObjectRow
                    key={member.key}
                    icon={<MapIcon kind={member.kind} state={member.used ? 'route' : 'unused'} />}
                    name={member.name}
                    caption={member.kindLabel}
                    note={member.role || undefined}
                    dashed={!member.used}
                    onSelect={onSelectObject ? () => onSelectObject(member.key) : undefined}
                    onHover={onHoverObject ? (hovering) => onHoverObject(hovering ? member.key : null) : undefined}
                  />
                ))}
                {info.platformGap && <ObjectRow icon={<MapIcon kind="platform" state="missing" />} name={info.platformGap === 'missing' ? 'No platform in OSM' : 'Platform not loaded yet'} dashed />}
              </ul>
            )}
          </section>
        ) : null}

        {!info.members && (<>
        <section className="space-y-2">
          <Heading note="loaded routes only">Used by</Heading>
          {info.usedBy.length === 0 && info.areas.length === 0 ? (
            <PanelMessage>No loaded route lists this object.</PanelMessage>
          ) : (
            <ul className="overflow-hidden rounded-lg border border-border">
              {info.areas.map((area) => (
                <ObjectRow key={area.key} icon={<MapIcon kind="area" />} name={area.name} caption="Stop area" onSelect={onSelectObject ? () => onSelectObject(area.key) : undefined} />
              ))}
              {info.usedBy.map(({ route, role, position, total }) => (
                <ObjectRow
                  key={route.id}
                  icon={<span className="ui-code text-caption text-ink-subtle">{role}</span>}
                  name={routeLabel(route, routes).text}
                  caption={position !== undefined ? `Stop ${position} of ${total}` : undefined}
                  note={context?.id === route.id ? 'this route' : undefined}
                  onSelect={() => onOpenRoute(route, info.key)}
                />
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-2">
          <Heading>The node</Heading>
          {!info.tags ? (
            <PanelMessage>Tags not loaded yet.</PanelMessage>
          ) : info.preset ? (
            <FieldList rows={fieldRows(info.tags, info.preset)} />
          ) : (
            <PanelMessage>No fields for this kind of object. See all tags below.</PanelMessage>
          )}
        </section>

        <TagList tags={info.tags} />
        </>)}
        {info.members && info.tags && <TagList tags={info.tags} />}
      </PanelBody>
    </PanelShell>
  )
}
