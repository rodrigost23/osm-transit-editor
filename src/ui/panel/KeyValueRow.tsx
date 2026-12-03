import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface KeyValueRowProps {
  label: ReactNode
  value: ReactNode
  /** A row of the other route: dashed, as it is not linked to the selected one. */
  dashed?: boolean
  /** Let the label wrap onto several lines instead of being cut short. */
  wrap?: boolean
  /** Show the value in the text font, not the code font. */
  plain?: boolean
}

/** A label on the left and a code value on the right, in a bordered row. */
export function KeyValueRow({ label, value, dashed = false, wrap = false, plain = false }: KeyValueRowProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 rounded-lg border px-3 py-2',
        dashed ? 'border-dashed border-border-subtle' : 'border-border bg-surface',
      )}
    >
      <span className={cn('min-w-0', wrap ? 'break-words' : 'truncate', dashed && 'text-ink-muted')}>{label}</span>
      <span className={cn('shrink-0 text-right text-ink-subtle', plain ? 'text-caption' : 'ui-code', wrap && 'max-w-[45%]')}>{value}</span>
    </div>
  )
}
