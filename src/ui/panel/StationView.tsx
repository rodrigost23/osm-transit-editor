import type { ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { lineColourTag, type StationDetails } from '@/core/data/geojson'
import { entranceInfos, groupEntrances, type EntranceGroup, type EntranceInfo } from '@/core/data/station-entrances'
import { stopAreaOf, type Platform, type RouteSource, type Stop, type StopAreaMember } from '@/core/data/route'
import { isPlatformRole } from '@/core/osm/ptv2'
import { resolveColour } from '@/core/data/colour'
import { displayStopName, routeLabel } from '@/ui/format'
import { cn } from '@/lib/utils'
import { PanelShell } from './PanelShell'
import { PanelHeader } from './PanelHeader'
import { PanelBody } from './PanelBody'
import { OsmId } from './OsmId'
import { RawTags } from './RawTags'
import { tagsOfKey, tagsOfStopArea } from './raw-tags'
import { parseRefKey, type RefKey } from '@/core/osm/model'
import { MapIcon } from '@/ui/map-icons/MapIcon'
import { itemKindOf } from '@/ui/map-icons/item-kind'
import { ObjectRow } from '@/ui/objects/ObjectRow'

export interface StationViewProps {
  stop: Stop
  /** The route the station is opened from. Its stops and platforms are the ones shown as in the route. */
  route: RouteSource
  /** The stops and platforms of the station in the selected route. */
  details: StationDetails
  /** 1-based position of the station in the route. */
  position: number
  total: number
  lineName: string
  onBack: () => void
  /** Opens an object of the station (a stop position, platform or entrance) in its own page. */
  onSelectObject: (key: RefKey) => void
}

/** A member role in plain words. Only entry and exit restrictions are worth a note. */
function roleNote(role: string | undefined): string {
  if (role?.endsWith('entry_only')) return 'entry only'
  if (role?.endsWith('exit_only')) return 'exit only'
  return ''
}

/** One row of a card. A row with a key opens that object; its id and tags sit under it, outside the button. */
function Row({ icon, name, caption, note, dashed, role, osmKey, route, onSelect }: { icon: ReactNode; name: ReactNode; caption?: ReactNode; note?: string; dashed?: boolean; role?: string; osmKey?: string; route?: RouteSource; onSelect?: (key: RefKey) => void }) {
  const ref = osmKey ? parseRefKey(osmKey) : undefined
  return (
    <ObjectRow
      icon={icon}
      name={name}
      caption={caption}
      note={note}
      dashed={dashed}
      onSelect={osmKey && onSelect ? () => onSelect(osmKey) : undefined}
      footer={
        ref || (osmKey && route) ? (
          <>
            {ref && <OsmId type={ref.type} id={ref.id} />}
            {role && role !== 'stop' && <span className="ui-code"> · {role}</span>}
            {osmKey && route && <RawTags tags={tagsOfKey(route, osmKey)} />}
          </>
        ) : undefined
      }
    />
  )
}

/** A bordered card of rows. The selected route's card is outlined in the accent. */
function Card({ title, hint, tag, colour, current, dashed, children }: { title?: string; hint?: string; tag?: string; colour?: string; current?: boolean; dashed?: boolean; children: ReactNode }) {
  return (
    <div className={cn('overflow-hidden rounded-lg border', current ? 'border-accent shadow-[0_0_0_1px_var(--color-accent)]' : dashed ? 'border-dashed border-border-control' : 'border-border')}>
      {title && (
        <div className={cn('flex items-center gap-2 px-2.5 py-2 font-semibold', current ? 'bg-accent-tint' : 'bg-surface-sunken')}>
          <span aria-hidden className="h-3 w-1 shrink-0 rounded-sm" style={{ background: colour }} />
          <span className="min-w-0 flex-1 break-words" title={hint}>{title}</span>
          {tag && <span className="text-caption font-normal text-ink-subtle">{tag}</span>}
        </div>
      )}
      <ul>{children}</ul>
    </div>
  )
}

function Heading({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <h3 className="text-caption flex items-baseline pt-1 font-semibold tracking-wide text-ink-subtle uppercase">
      {children}
      {note && <span className="ml-auto font-normal tracking-normal normal-case">{note}</span>}
    </h3>
  )
}

/** True when the route lists platform members that were not loaded, so a missing platform may only be missing from the data at hand. */
function hasUnloadedPlatforms(route: RouteSource): boolean {
  const listed = (route.members ?? []).filter((member) => isPlatformRole(member.role)).length
  return listed > (route.platforms ?? []).length
}

const ENTRANCE_GROUP_LIMIT = 4

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

/** One line of the inventory: whether the kind of object is mapped, and what is known of it. */
function InventoryRow({ found, label, children }: { found: boolean; label: string; children: ReactNode }) {
  const Icon = found ? Check : X
  return (
    <li className="flex items-baseline gap-2 border-t border-border-subtle py-1.5 first:border-t-0">
      <Icon aria-hidden className={cn('size-3.5 shrink-0 self-center', found ? 'text-success' : 'text-warning')} />
      <span className="w-[88px] shrink-0 font-semibold">{label}</span>
      <span className="text-caption min-w-0 flex-1 text-ink-muted">{children}</span>
    </li>
  )
}

function entranceDescription(entrance: EntranceInfo): string {
  const use = entrance.use === 'entry' ? 'entry only' : entrance.use === 'exit' ? 'exit only' : 'in and out'
  const place = entrance.metres !== undefined ? `${entrance.metres} m ${entrance.direction}` : ''
  return [use, place, ...entrance.notes].filter(Boolean).join(' · ')
}

function EntranceRows({ entrances, route, onSelect }: { entrances: readonly EntranceInfo[]; route: RouteSource; onSelect: (key: RefKey) => void }) {
  return entrances.map((entrance) => (
    <Row
      key={entrance.key}
      icon={<MapIcon kind="entrance" use={entrance.use} />}
      osmKey={entrance.key}
      route={route}
      onSelect={onSelect}
      role={entrance.role}
      name={
        <>
          {entrance.name || 'Entrance'}
          {entrance.ref ? <span className="font-semibold"> · {entrance.ref}</span> : <span className="text-ink-subtle"> · no ref</span>}
        </>
      }
      caption={entranceDescription(entrance)}
    />
  ))
}

/** Entrances that share a name, as a counted group: what tells them apart is on each row. */
function EntranceGroupCard({ group, route, onSelect }: { group: EntranceGroup; route: RouteSource; onSelect: (key: RefKey) => void }) {
  const visible = group.entrances.slice(0, ENTRANCE_GROUP_LIMIT)
  const hidden = group.entrances.slice(ENTRANCE_GROUP_LIMIT)
  const chips = [
    group.both > 0 && `${group.both} in and out`,
    group.entry > 0 && `${group.entry} entry only`,
    group.exit > 0 && `${group.exit} exit only`,
    group.withoutRef > 0 && `${group.withoutRef} without ref`,
  ].filter(Boolean) as string[]
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="flex items-center gap-2.5 bg-surface-sunken px-2.5 py-2 font-semibold">
        <MapIcon kind="entrance" />
        <span className="min-w-0 flex-1 break-words">{group.name || 'Unnamed'}</span>
        <span className="text-caption font-normal text-ink-subtle">{plural(group.entrances.length, 'entrance')}</span>
      </div>
      <div className="flex flex-wrap gap-1.5 border-t border-border-subtle px-2.5 py-1.5">
        {chips.map((chip) => (
          <span key={chip} className={cn('text-caption rounded-sm border px-1.5', chip.endsWith('without ref') ? 'border-warning bg-warning-tint text-warning' : 'border-border text-ink-muted')}>
            {chip}
          </span>
        ))}
      </div>
      <ul>
        <EntranceRows entrances={visible} route={route} onSelect={onSelect} />
      </ul>
      {hidden.length > 0 && (
        <details className="border-t border-border-subtle">
          <summary className="text-caption cursor-pointer px-2.5 py-1.5 text-accent">Show {hidden.length} more</summary>
          <ul>
            <EntranceRows entrances={hidden} route={route} onSelect={onSelect} />
          </ul>
        </details>
      )}
    </div>
  )
}

/**
 * The stop view of the left column. First what is mapped in OSM (and what is missing), then the stop and platforms of the
 * selected route, the other routes of the line, the entrances grouped by name, and anything in the station this line does not use.
 */
export function StationView({ stop, route, details, position, total, lineName, onBack, onSelectObject }: StationViewProps) {
  const area = stopAreaOf(route, stop.key)
  const colour = resolveColour(lineColourTag([route])).colour
  const siblings = [route, ...details.otherStops.map((item) => item.route)]

  const platformRows = (platforms: readonly Platform[], owner: RouteSource, state: 'route' | 'other'): ReactNode => {
    if (platforms.length === 0) {
      return <Row icon={<MapIcon kind="platform" state="missing" />} name={hasUnloadedPlatforms(owner) ? 'Platform not loaded yet' : 'No platform in OSM'} dashed />
    }
    return platforms.map((platform) => {
      const sharedWith = state === 'route' ? details.otherStops.filter((item) => item.route.platforms?.some((other) => other.key === platform.key)).length : 0
      return (
        <Row
          key={platform.key}
          icon={<MapIcon kind="platform" state={state} colour={colour} />}
          osmKey={platform.key}
          route={owner}
          onSelect={onSelectObject}
          name={platform.name || 'Platform'}
          caption={[platform.ref ? `ref ${platform.ref}` : '', platform.outline?.length ? 'area' : ''].filter(Boolean).join(' · ') || undefined}
          note={sharedWith > 0 ? `also in ${plural(sharedWith, 'route')}` : undefined}
        />
      )
    })
  }

  // The other routes of the line at this station, with the stop and the platforms each lists.
  const others = details.otherStops.map(({ route: other, stop: otherStop }) => ({
    route: other,
    stop: otherStop,
    platforms: details.otherPlatforms.filter((item) => item.route.id === other.id).map((item) => item.platform),
  }))

  // Members of the stop area that no route of the line lists: entrances apart, the rest not used by this line.
  const listed = new Set<string>([
    stop.key,
    ...(route.stops ?? []).map((item) => item.key),
    ...(route.platforms ?? []).map((item) => item.key),
    ...details.otherStops.map((item) => item.stop.key),
    ...details.otherPlatforms.map((item) => item.platform.key),
  ])
  const members: StopAreaMember[] = area?.members ?? []
  const entrances = entranceInfos(members, [stop.lon, stop.lat], (key) => tagsOfKey(route, key))
  const groups = groupEntrances(entrances)
  // The station itself is never a member of a route, so it is not "not used": the panel is already about it.
  const unlinked = members.filter((member) => member.kind !== 'Entrance' && member.kind !== 'Station' && !listed.has(member.key))
  const stations = members.filter((member) => member.kind === 'Station')
  const facilities = members.filter((member) => member.kind === 'Stairs' || member.kind === 'Elevator')
  const platformCount = new Set([...details.platforms, ...details.otherPlatforms.map((item) => item.platform), ...others.flatMap((item) => item.platforms)].map((platform) => platform.key)).size
  const sharedStop = details.otherStops.filter((item) => item.stop.key === stop.key).length
  const noRef = entrances.filter((entrance) => !entrance.ref).length

  return (
    <PanelShell
      label={displayStopName(stop.name)}
      header={
        <PanelHeader
          back={{ label: lineName, onClick: onBack }}
          title={displayStopName(stop.name)}
          subtitle={`Stop ${position} of ${total} · ${area ? 'in a stop area' : 'no stop area'}`}
        />
      }
    >
      <PanelBody className="space-y-3 text-[13px]">
        <Heading>What is mapped in OSM</Heading>
        <ul className="rounded-lg bg-surface-sunken px-2.5 py-1">
          <InventoryRow found label="Stop position">
            {plural(1 + others.length, 'stop')} across {plural(siblings.length, 'route')}
            {sharedStop > 0 && `, one shared with ${plural(sharedStop, 'other route')}`}
          </InventoryRow>
          <InventoryRow found={platformCount > 0} label="Platform">
            {platformCount > 0 ? plural(platformCount, 'platform') : hasUnloadedPlatforms(route) ? 'listed by the route, not loaded yet' : 'none in this route'}
          </InventoryRow>
          <InventoryRow found={Boolean(area)} label="Stop area">
            {area ? <OsmId type="relation" id={area.id} /> : 'none (optional for a bus stop)'}
          </InventoryRow>
          {stations.length > 0 && (
            <InventoryRow found label="Station">
              {stations.map((member) => {
                const ref = parseRefKey(member.key)
                return (
                  <span key={member.key} className="mr-2 inline-block">
                    {member.name ? `${member.name} ` : ''}
                    {ref && <OsmId type={ref.type} id={ref.id} />}
                  </span>
                )
              })}
            </InventoryRow>
          )}
          <InventoryRow found={entrances.length > 0} label="Entrances">
            {entrances.length > 0 ? `${entrances.length} mapped${noRef > 0 ? `, ${noRef} without ref` : ''}` : 'none mapped'}
          </InventoryRow>
          {facilities.length > 0 && (
            <InventoryRow found label="Facilities">
              {plural(facilities.length, 'stairway or elevator')}
            </InventoryRow>
          )}
        </ul>
        {area && <RawTags tags={tagsOfStopArea(route, area.id)} />}

        <Card title={routeLabel(route, siblings).text} hint={routeLabel(route, siblings).why} tag="this route" colour={colour} current>
          <Row icon={<MapIcon kind="stop" colour={colour} />} osmKey={stop.key} route={route} onSelect={onSelectObject} name={displayStopName(stop.name) || 'Stop position'} caption="Stop position" role={stop.role} note={roleNote(stop.role)} />
          {platformRows(details.platforms, route, 'route')}
        </Card>

        {others.map(({ route: other, stop: otherStop, platforms }) => (
          <Card key={other.id} title={routeLabel(other, siblings).text} hint={routeLabel(other, siblings).why} tag="other route" colour={colour}>
            <Row icon={<MapIcon kind="stop" state="other" colour={colour} />} osmKey={otherStop.key} route={other} onSelect={onSelectObject} name={displayStopName(otherStop.name) || 'Stop position'} caption="Stop position" role={otherStop.role} note={roleNote(otherStop.role)} />
            {platforms.length > 0 && platformRows(platforms, other, 'other')}
          </Card>
        ))}

        {groups.length > 0 && (
          <>
            <Heading note={plural(entrances.length, 'entrance')}>Entrances</Heading>
            {groups.map((group) =>
              group.entrances.length > 1 ? (
                <EntranceGroupCard key={group.name} group={group} route={route} onSelect={onSelectObject} />
              ) : (
                <Card key={group.name}>
                  <EntranceRows entrances={group.entrances} route={route} onSelect={onSelectObject} />
                </Card>
              ),
            )}
          </>
        )}

        {unlinked.length > 0 && (
          <>
            <Heading>Not used by this line</Heading>
            <Card dashed>
              {unlinked.map((member) => (
                <Row key={member.key} icon={<MapIcon kind={itemKindOf(member.kind)} state="unused" />} osmKey={member.key} route={route} onSelect={onSelectObject} role={member.role} name={member.name || member.kind || 'Stop'} caption={member.kind} note={roleNote(member.role)} dashed />
              ))}
            </Card>
          </>
        )}
      </PanelBody>
    </PanelShell>
  )
}
