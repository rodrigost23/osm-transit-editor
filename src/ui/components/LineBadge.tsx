import { cn } from '@/lib/utils'
import { badgeInk, needsEdge } from '@/ui/colour'

interface LineBadgeProps {
  /** The line's colour, from its OSM colour tag. */
  colour: string
  /** The line's ref, shown as text so the line is never identified by colour alone. */
  reference: string
  className?: string
}

/** The line's reference on its colour. The text colour is chosen for contrast; pale colours get a hairline edge. */
export function LineBadge({ colour, reference, className }: LineBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex min-w-5 flex-none items-center justify-center rounded-sm px-1.5 py-0.5 text-[12px] leading-4 font-bold tabular-nums',
        className,
      )}
      style={{
        background: colour,
        color: badgeInk(colour),
        boxShadow: needsEdge(colour) ? 'inset 0 0 0 1px #1b243099' : undefined,
      }}
    >
      {reference}
    </span>
  )
}
