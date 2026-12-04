import type { ReactNode } from 'react'
import { CircleDot, DoorOpen, LogIn, LogOut } from 'lucide-react'
import { entranceUse, lineColourTag, type StationDetails } from '@/core/data/geojson'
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
import { parseRefKey } from '@/core/osm/model'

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
}

type Marker = 'stop' | 'platform' | 'entrance' | 'other'

/** A member role in plain words. Only entry and exit restrictions are worth a note. */
function roleNote(role: string | undefined): string {
  if (role?.endsWith('entry_only')) return 'entry only'
  if (role?.endsWith('exit_only')) return 'exit only'
  return ''
}

/** The map marker of a member kind: a ring for a stop, a bar for a platform, a square for an entrance. A dashed outline means not linked or missing. */
function MarkerIcon({ marker, dashed, role }: { marker: Marker; dashed?: boolean; role?: string }) {
  if (marker === 'stop') {
    return <span aria-hidden className={cn('size-3 rounded-full border-[3px] bg-surface', dashed ? 'border-dashed border-border-control' : 'border-ink')} />
  }
  if (marker === 'platform') {
    return <span aria-hidden className={cn('h-[9px] w-3.5 rounded-sm', dashed ? 'border-2 border-dashed border-border-control' : 'bg-accent')} />
  }
  if (marker === 'other') return <CircleDot aria-hidden className="size-4 text-ink-subtle" />
  const use = entranceUse(role)
  const Icon = use === 'entry' ? LogIn : use === 'exit' ? LogOut : DoorOpen
  return <Icon aria-hidden className={cn('size-4', dashed ? 'text-ink-subtle' : 'text-ink')} />
}

/** One row of a card: marker, name, a small caption and an optional note on the right. */
function Row({ marker, name, caption, note, dashed, role, osmKey, route }: { marker: Marker; name: string; caption?: string; note?: string; dashed?: boolean; role?: string; osmKey?: string; route?: RouteSource }) {
  const ref = osmKey ? parseRefKey(osmKey) : undefined
  return (
    <li className={cn('flex items-center gap-2.5 border-t border-border-subtle px-2.5 py-2 first:border-t-0 hover:bg-surface-hover', dashed && 'text-ink-subtle')}>
      <span className="flex w-4 shrink-0 justify-center">
        <MarkerIcon marker={marker} dashed={dashed} role={role} />
      </span>
      <span className="min-w-0 flex-1 break-words">
        {name}
        {caption && <span className="text-caption block text-ink-subtle">{caption}</span>}
        {role && role !== 'stop' && <span className="ui-code text-caption block text-ink-subtle">{role}</span>}
        {ref && <OsmId type={ref.type} id={ref.id} className="text-caption" />}
        {osmKey && route && <RawTags tags={tagsOfKey(route, osmKey)} />}
      </span>
      {note && <span className="text-caption shrink-0 rounded-sm border border-border px-1.5 text-ink-muted">{note}</span>}
    </li>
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

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="text-caption pt-1 font-semibold tracking-wide text-ink-subtle uppercase">{children}</h3>
}

/** True when the route lists platform members that were not loaded, so a missing platform may only be missing from the data at hand. */
function hasUnloadedPlatforms(route: RouteSource): boolean {
  const listed = (route.members ?? []).filter((member) => isPlatformRole(member.role)).length
  return listed > (route.platforms ?? []).length
}

function platformRows(platforms: readonly Platform[], route: RouteSource): ReactNode {
  if (platforms.length === 0) return <Row marker="platform" name={hasUnloadedPlatforms(route) ? 'Platform not loaded yet' : 'No platform in OSM'} dashed />
  return platforms.map((platform) => <Row key={platform.key} marker="platform" osmKey={platform.key} route={route} name={platform.name || 'Platform'} caption={platform.ref ? `ref ${platform.ref}` : undefined} />)
}

/** The station view of the left column: a card for the selected route and for each other route of the line, then entrances and anything not linked to a route. */
export function StationView({ stop, route, details, position, total, lineName, onBack }: StationViewProps) {
  const area = stopAreaOf(route, stop.key)
  const colour = resolveColour(lineColourTag([route])).colour

  const siblings = [route, ...details.otherStops.map((item) => item.route)]

  // The other routes of the line at this station, with the stop and the platforms each lists.
  const others = details.otherStops.map(({ route: other, stop: otherStop }) => ({
    route: other,
    stop: otherStop,
    platforms: details.otherPlatforms.filter((item) => item.route.id === other.id).map((item) => item.platform),
  }))

  // Members of the stop area that no route of the line lists: entrances apart, the rest not linked.
  const listed = new Set<string>([
    stop.key,
    ...(route.stops ?? []).map((item) => item.key),
    ...(route.platforms ?? []).map((item) => item.key),
    ...details.otherStops.map((item) => item.stop.key),
    ...details.otherPlatforms.map((item) => item.platform.key),
  ])
  const members: StopAreaMember[] = area?.members ?? []
  const entrances = members.filter((member) => member.kind === 'Entrance')
  const unlinked = members.filter((member) => member.kind !== 'Entrance' && !listed.has(member.key))
  const markerOf = (member: StopAreaMember): Marker => (member.kind === 'Platform' ? 'platform' : member.kind === 'Stop position' ? 'stop' : member.kind === 'Entrance' ? 'entrance' : 'other')

  return (
    <PanelShell
      label={displayStopName(stop.name)}
      header={
        <PanelHeader
          back={{ label: lineName, onClick: onBack }}
          title={displayStopName(stop.name)}
          subtitle={`Stop ${position} of ${total} · ${area ? 'stop area' : 'no stop area'}`}
        />
      }
    >
      <PanelBody className="space-y-3 text-[13px]">
        {area && (
          <div className="text-caption text-ink-muted">
            Stop area <OsmId type="relation" id={area.id} />
            <RawTags tags={tagsOfStopArea(route, area.id)} />
          </div>
        )}
        {!area && <p className="rounded-lg bg-surface-sunken px-3 py-2 text-caption text-ink-muted">Not grouped in a stop area. Grouping keeps the stops, platforms and entrances of the station together.</p>}

        <Card title={routeLabel(route, siblings).text} hint={routeLabel(route, siblings).why} tag="this route" colour={colour} current>
          <Row marker="stop" osmKey={stop.key} route={route} name={displayStopName(stop.name) || 'Stop'} caption="Stop" role={stop.role} note={roleNote(stop.role)} />
          {platformRows(details.platforms, route)}
        </Card>

        {others.map(({ route: other, stop: otherStop, platforms }) => (
          <Card key={other.id} title={routeLabel(other, siblings).text} hint={routeLabel(other, siblings).why} tag="other route" colour={colour}>
            <Row marker="stop" osmKey={otherStop.key} route={other} name={displayStopName(otherStop.name) || 'Stop'} caption="Stop" role={otherStop.role} note={roleNote(otherStop.role)} />
            {platforms.length > 0 && platformRows(platforms, other)}
          </Card>
        ))}

        {entrances.length > 0 && (
          <>
            <Heading>Entrances</Heading>
            <Card>
              {entrances.map((member) => (
                 <Row key={member.key} marker="entrance" osmKey={member.key} route={route} role={member.role} name={member.name || 'Entrance'} note={roleNote(member.role)} />
              ))}
            </Card>
          </>
        )}

        {unlinked.length > 0 && (
          <>
            <Heading>Not used by this line</Heading>
            <Card dashed>
              {unlinked.map((member) => (
                <Row key={member.key} marker={markerOf(member)} osmKey={member.key} route={route} role={member.role} name={member.name || member.kind || 'Stop'} caption={member.kind} note={roleNote(member.role)} dashed />
              ))}
            </Card>
          </>
        )}
      </PanelBody>
    </PanelShell>
  )
}
