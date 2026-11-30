import type { RouteSource } from '@/core/data/geojson'
import { directionLabel } from '@/ui/format'
import { cn } from '@/lib/utils'

export interface RouteTabsProps {
  /** Every route of the line, one per direction. */
  variants: RouteSource[]
  currentId: number
  onChoose: (variant: RouteSource) => void
}

/** The routes of a line as tabs, one per direction. */
export function RouteTabs({ variants, currentId, onChoose }: RouteTabsProps) {
  return (
    <div className="flex gap-3 border-b border-border-subtle px-4" role="tablist" aria-label="Routes">
      {variants.map((variant) => {
        const active = variant.id === currentId
        return (
          <button
            key={variant.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChoose(variant)}
            className={cn(
              'min-w-0 max-w-full cursor-pointer truncate border-b-2 py-2 text-[12px] leading-4 font-semibold focus-visible:outline-none focus-visible:shadow-focus',
              active ? 'border-accent text-accent' : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {directionLabel(variant)}
          </button>
        )
      })}
    </div>
  )
}
