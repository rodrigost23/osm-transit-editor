import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

/** A card: white, bordered, rounded, with a panel shadow. The caller sets its width. */
export function Panel({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn('flex max-h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-panel', className)}
      {...props}
    />
  )
}
