import { stopAreaOf, type RouteSource, type Stop, type StationDetails, type StopAreaMember } from '@/core/data/geojson'
import { displayStopName } from '@/ui/format'
import { cn } from '@/lib/utils'
import { PanelShell } from './PanelShell'
import { PanelHeader } from './PanelHeader'
import { PanelBody } from './PanelBody'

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

/** One station member as a row: what it is, its name, and whether the selected route uses it. */
interface MemberRow {
  key: string
  label: string
  note: string
  inRoute: boolean
}

type Group = 'Stops' | 'Platforms' | 'Entrances' | 'Other'
const GROUPS: Group[] = ['Stops', 'Platforms', 'Entrances']

/** The group a member belongs to, from its kind. Anything without a transport kind goes to Other. */
function groupOf(kind: string | undefined): Group {
  if (kind === 'Stop position') return 'Stops'
  if (kind === 'Platform') return 'Platforms'
  if (kind === 'Entrance') return 'Entrances'
  return 'Other'
}

/** A member role in plain words. Only entry and exit restrictions are worth a note. */
function roleNote(member: StopAreaMember): string {
  if (member.role.endsWith('entry_only')) return 'entry only'
  if (member.role.endsWith('exit_only')) return 'exit only'
  return ''
}

/** One row of the station list. Members of the route are solid; the others are faded. */
function MemberRowView({ row }: { row: MemberRow }) {
  return (
    <li
      className={cn(
        'flex items-start gap-2 rounded-lg border px-3 py-2',
        row.inRoute ? 'border-border bg-surface' : 'border-transparent text-ink-subtle opacity-60',
      )}
    >
      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', row.inRoute ? 'bg-accent' : 'bg-border')} />
      <span className="min-w-0 flex-1 break-words">{row.label}</span>
      {row.note && <span className="text-caption shrink-0 text-ink-subtle">{row.note}</span>}
    </li>
  )
}

/** The station view of the left column: the members of the station, grouped by kind, the route's own first. */
export function StationView({ stop, route, details, position, total, lineName, onBack }: StationViewProps) {
  const area = stopAreaOf(route, stop.key)
  const routeKeys = new Set([...(route.stops ?? []), ...(route.platforms ?? [])].map((item) => item.key))

  // With a station area, its members are the list. Without one, only the stop and platforms of the route are shown.
  const rows: { group: Group; row: MemberRow }[] = area
    ? area.members.map((member) => ({
        group: groupOf(member.kind),
        row: { key: member.key, label: member.name || member.kind || 'Stop', note: roleNote(member), inRoute: routeKeys.has(member.key) },
      }))
    : [
        { group: 'Stops' as Group, row: { key: stop.key, label: displayStopName(stop.name) || 'Stop', note: stop.role?.endsWith('entry_only') ? 'entry only' : '', inRoute: true } },
        ...details.platforms.map((platform) => ({
          group: 'Platforms' as Group,
          row: { key: platform.key, label: platform.name || 'Platform', note: '', inRoute: true },
        })),
      ]

  return (
    <PanelShell
      label={displayStopName(stop.name)}
      header={<PanelHeader back={{ label: lineName, onClick: onBack }} title={displayStopName(stop.name)} subtitle={`Station ${position} of ${total}`} />}
    >
      <PanelBody className="space-y-5">
        {area?.name && area.name !== stop.name && <p className="text-caption text-ink-subtle">{area.name}</p>}
        {[...GROUPS, 'Other' as Group].map((group) => {
          const items = rows.filter((item) => item.group === group)
          if (items.length === 0) return null
          const list = (
            <ul className="space-y-2">
              {items.map((item) => (
                <MemberRowView key={item.row.key} row={item.row} />
              ))}
            </ul>
          )
          if (group !== 'Other') {
            return (
              <section key={group} className="space-y-2">
                <h3 className="text-caption font-semibold text-ink-muted">{group}</h3>
                {list}
              </section>
            )
          }
          return (
            <details key={group} className="space-y-2">
              <summary className="text-caption cursor-pointer font-semibold text-ink-muted">Other</summary>
              {list}
            </details>
          )
        })}
      </PanelBody>
    </PanelShell>
  )
}
