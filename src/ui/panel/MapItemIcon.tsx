import { ArrowUpDown, Footprints, LogIn, LogOut, TrainFront, type LucideIcon } from 'lucide-react'
import type { EntranceUse } from '@/core/data/station-entrances'
import type { MapItemKind, MapItemState } from './item-kind'
import { cn } from '@/lib/utils'

const FACILITY: Partial<Record<MapItemKind, LucideIcon>> = { stairs: Footprints, elevator: ArrowUpDown, area: TrainFront }

/**
 * The marker of an OSM object in the panel, the same vocabulary as on the map: a ring for a stop position, a bar for a
 * platform, a light tile with a log-in or log-out glyph for an entrance, a round badge for stairs and elevators.
 * The route colour tells which route; the fill and outline tell the state.
 */
export function MapItemIcon({ kind, state = 'route', use, colour }: { kind: MapItemKind; state?: MapItemState; use?: EntranceUse; colour?: string }) {
  const line = state === 'unused' ? '#8a93a0' : state === 'other' ? `color-mix(in srgb, ${colour ?? '#1b2430'} 45%, white)` : (colour ?? '#1b2430')
  if (kind === 'stop') {
    return <span aria-hidden className={cn('size-3.5 rounded-full border-[3px] bg-surface', state === 'missing' && 'border-dashed border-border-control')} style={state === 'missing' ? undefined : { borderColor: line }} />
  }
  if (kind === 'platform') {
    return <span aria-hidden className={cn('h-2 w-[18px] rounded-sm', state === 'missing' && 'border-2 border-dashed border-border-control')} style={state === 'missing' ? undefined : { background: line }} />
  }
  if (kind === 'entrance') {
    const Icon = use === 'exit' ? LogOut : LogIn
    return (
      <span aria-hidden className={cn('grid size-[22px] place-items-center rounded-md border-2 bg-surface', state === 'missing' ? 'border-dashed border-border-control text-ink-subtle' : state === 'route' ? 'border-ink text-ink' : 'border-border-control text-ink-subtle')}>
        <Icon className="size-3.5" strokeWidth={2.4} />
      </span>
    )
  }
  const Icon = FACILITY[kind] ?? TrainFront
  return (
    <span aria-hidden className={cn('grid size-5 place-items-center rounded-full border-2 bg-surface', state === 'route' ? 'border-ink text-ink' : 'border-border-control text-ink-subtle')}>
      {kind === 'other' ? <span className="size-1.5 rounded-full bg-current" /> : <Icon className="size-3" strokeWidth={2.4} />}
    </span>
  )
}
