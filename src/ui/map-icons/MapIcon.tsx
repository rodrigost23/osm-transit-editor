import { ArrowUpDown, Footprints, LogIn, LogOut, TrainFront, type LucideIcon } from 'lucide-react'
import type { EntranceUse } from '@/core/data/station-entrances'
import { MODE_ICONS } from '@/ui/components/mode-icons'
import { cn } from '@/lib/utils'
import type { MapItemKind, MapItemState } from './item-kind'

/**
 * THE marker of an OSM object. Anything that stands for a stop position, platform, entrance, stairway, elevator or
 * stop area, in a panel, a list or an overlay, renders this component instead of drawing its own shape. The same
 * look is drawn on the map canvas by `entrance-images.tsx`, so a change to a marker is made in these two files only.
 *
 * - Shape tells the kind: ring = stop position, bar = platform, rounded white tile = entrance, white disc = facility.
 * - Colour tells the route (`colour`), muted for another route and grey for an item this line does not use.
 * - A dashed outline means the object should exist but is not loaded; it is never used for anything else.
 * - Tiles are white with no outline and a soft shadow, like markers in common map apps. Never a dark border.
 * - An entrance is 22 px with only the log-in or log-out glyph (log-in also for both ways). The `large` entrance is
 *   32 px, shows the transport mode icon (`mode`) and a corner badge with the glyph; it is for the highest zoom.
 */
export function MapIcon({ kind, state = 'route', use, colour, large = false, mode }: { kind: MapItemKind; state?: MapItemState; use?: EntranceUse; colour?: string; large?: boolean; mode?: string }) {
  const line = state === 'unused' ? '#8a93a0' : state === 'other' ? `color-mix(in srgb, ${colour ?? '#1b2430'} 45%, white)` : (colour ?? '#1b2430')
  const glyphColour = state === 'route' ? 'text-ink' : 'text-ink-subtle'
  if (kind === 'stop') {
    return <span aria-hidden className={cn('size-3.5 rounded-full border-[3px] bg-surface shadow-control', state === 'missing' && 'border-dashed border-border-control')} style={state === 'missing' ? undefined : { borderColor: line }} />
  }
  if (kind === 'platform') {
    return <span aria-hidden className={cn('h-2 w-[18px] rounded-sm shadow-control', state === 'missing' && 'border-2 border-dashed border-border-control')} style={state === 'missing' ? undefined : { background: line }} />
  }
  if (kind === 'entrance') {
    const Glyph = use === 'exit' ? LogOut : LogIn
    const Mode = mode && large ? (MODE_ICONS[mode] ?? TrainFront) : Glyph
    return (
      <span aria-hidden className={cn('relative grid place-items-center bg-surface shadow-control', large ? 'size-8 rounded-lg' : 'size-[22px] rounded-md', state === 'missing' ? 'border-2 border-dashed border-border-control text-ink-subtle' : glyphColour)}>
        <Mode className={large ? 'size-5' : 'size-3.5'} strokeWidth={large ? 2.2 : 2.4} />
        {large && (
          <span className="absolute -right-1.5 -bottom-1.5 grid size-4 place-items-center rounded-full border-[1.5px] border-surface bg-accent text-on-accent shadow-control">
            <Glyph className="size-2.5" strokeWidth={3} />
          </span>
        )}
      </span>
    )
  }
  const Icon: LucideIcon | undefined = kind === 'stairs' ? Footprints : kind === 'elevator' ? ArrowUpDown : kind === 'area' ? TrainFront : undefined
  return (
    <span aria-hidden className={cn('grid size-5 place-items-center rounded-full bg-surface shadow-control', glyphColour)}>
      {Icon ? <Icon className="size-3" strokeWidth={2.4} /> : <span className="size-1.5 rounded-full bg-current" />}
    </span>
  )
}
