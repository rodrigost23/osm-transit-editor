import { ChevronRight } from 'lucide-react'
import type { RouteSource } from '@/core/data/route'
import { routeLabel } from '@/ui/format'
import { groupVariants } from './variants'

/** The two-line content of a route: its direction, then its id and station count in the code font. */
export function RouteLines({ variant, siblings }: { variant: RouteSource; siblings: RouteSource[] }) {
  const named = (variant.stops ?? []).filter((stop) => stop.name).length
  const { text: label, why } = routeLabel(variant, siblings)
  return (
    <span className="block min-w-0">
      <span className="line-clamp-2 block text-[13px] leading-5 font-semibold text-ink" title={`${label}\n${why}`}>
        {label}
      </span>
      <span className="ui-code block truncate text-[11px] leading-4 text-ink-subtle">
        route {variant.id}
        {named > 0 ? ` · ${named} stops` : ''}
      </span>
    </span>
  )
}

export interface RouteListProps {
  /** Every route of the line, one per direction. */
  variants: RouteSource[]
  /** Opens the route's own page. */
  onOpen: (variant: RouteSource) => void
}

/** The routes of a line, grouped by their end stations. Choosing one opens its page. */
export function RouteList({ variants, onOpen }: RouteListProps) {
  const groups = groupVariants(variants)
  return (
    <div className="px-2 pb-3">
      {groups.map((group) => (
        <section key={group.label}>
          {groups.length > 1 && <h3 className="ui-overline px-2 pt-2 pb-1">{group.label}</h3>}
          <ul>
            {group.routes.map((variant) => (
              <li key={variant.id}>
                <button
                  type="button"
                  onClick={() => onOpen(variant)}
                  className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-surface-hover focus-visible:shadow-focus focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1">
                    <RouteLines variant={variant} siblings={variants} />
                  </span>
                  <ChevronRight className="size-4 flex-none text-ink-subtle" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
