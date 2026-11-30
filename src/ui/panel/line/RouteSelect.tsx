import { ArrowLeftRight, ExternalLink } from 'lucide-react'
import type { RouteSource } from '@/core/data/geojson'
import { directionLabel } from '@/ui/format'
import { Button } from '@/ui/components/ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/ui/components/ui/select'
import { osmLink } from '../osm-link'
import { groupVariants, reverseVariant } from './variants'

export interface RouteSelectProps {
  /** Every route of the line, one per direction. */
  variants: RouteSource[]
  currentId: number
  onChoose: (variant: RouteSource) => void
}

/** The two-line content of a route: its direction, then its id and station count in the code font. */
function RouteLines({ variant }: { variant: RouteSource }) {
  const named = (variant.stops ?? []).filter((stop) => stop.name).length
  const label = directionLabel(variant)
  return (
    <span className="block min-w-0">
      <span className="line-clamp-2 block text-[13px] leading-5 font-semibold text-ink" title={label}>
        {label}
      </span>
      <span className="ui-code block truncate text-[11px] leading-4 text-ink-subtle">
        route {variant.id}
        {named > 0 ? ` · ${named} stations` : ''}
      </span>
    </span>
  )
}

/** The route of a line as a select, with buttons to reverse the direction and to open the route in OSM. */
export function RouteSelect({ variants, currentId, onChoose }: RouteSelectProps) {
  const current = variants.find((variant) => variant.id === currentId) ?? variants[0]
  const groups = groupVariants(variants)
  const grouped = groups.length > 1
  const reverse = reverseVariant(variants, current)
  const flat = variants.length <= 1

  const choose = (id: string) => {
    const next = variants.find((variant) => String(variant.id) === id)
    if (next) onChoose(next)
  }

  return (
    <div className="flex items-start gap-2 px-4 pt-3 pb-2">
      <Select value={String(current.id)} onValueChange={choose} disabled={flat}>
        <SelectTrigger
          aria-label="Route"
          className={flat ? 'h-auto w-full min-w-0 flex-1 bg-surface-sunken py-1.5 data-[size=default]:h-auto [&>svg]:hidden' : 'h-auto w-full min-w-0 flex-1 py-1.5 data-[size=default]:h-auto'}
        >
          <SelectValue>
            <RouteLines variant={current} />
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {groups.map((group) => {
            const items = group.routes.map((variant) => (
              <SelectItem key={variant.id} value={String(variant.id)}>
                <RouteLines variant={variant} />
              </SelectItem>
            ))
            return grouped ? (
              <SelectGroup key={group.label}>
                <SelectLabel>{group.label}</SelectLabel>
                {items}
              </SelectGroup>
            ) : (
              items
            )
          })}
        </SelectContent>
      </Select>
      {reverse && (
        <Button size="icon" variant="neutral" aria-label="Reverse direction" title="Reverse direction" onClick={() => onChoose(reverse)}>
          <ArrowLeftRight className="size-4" aria-hidden />
        </Button>
      )}
      <Button asChild size="icon" variant="ghost">
        <a href={osmLink('relation', current.id)} target="_blank" rel="noopener noreferrer" aria-label="Open route in OSM" title="Open route in OSM">
          <ExternalLink className="size-4" aria-hidden />
        </a>
      </Button>
    </div>
  )
}
