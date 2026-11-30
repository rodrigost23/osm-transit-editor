import { ArrowLeftRight, ExternalLink } from 'lucide-react'
import type { RouteSource } from '@/core/data/geojson'
import { directionLabel } from '@/ui/format'
import { Button } from '@/ui/components/ui/button'
import { Select, type SelectOption } from '@/ui/components/Select'
import { osmLink } from '../osm-link'
import { groupVariants, reverseVariant } from './variants'

export interface RouteSelectProps {
  /** Every route of the line, one per direction. */
  variants: RouteSource[]
  currentId: number
  onChoose: (variant: RouteSource) => void
}

/** The route of a line as a select, with buttons to reverse the direction and to open the route in OSM. */
export function RouteSelect({ variants, currentId, onChoose }: RouteSelectProps) {
  const current = variants.find((variant) => variant.id === currentId) ?? variants[0]
  const groups = groupVariants(variants)
  const grouped = groups.length > 1
  const options: SelectOption<number>[] = groups.flatMap((group) =>
    group.routes.map((variant) => {
      const named = (variant.stops ?? []).filter((stop) => stop.name).length
      return {
        id: variant.id,
        label: directionLabel(variant),
        description: `route ${variant.id}${named > 0 ? ` · ${named} stations` : ''}`,
        group: grouped ? group.label : undefined,
      }
    }),
  )
  const reverse = reverseVariant(variants, current)

  return (
    <div className="flex items-start gap-2 px-4 pt-3 pb-2">
      <Select
        className="flex-1"
        ariaLabel="Route"
        options={options}
        value={current.id}
        onChange={(id) => {
          const next = variants.find((variant) => variant.id === id)
          if (next) onChoose(next)
        }}
      />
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
