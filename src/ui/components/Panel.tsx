import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const widths = {
  sm: 'w-[320px]',
  md: 'w-[360px]',
  lg: 'w-[400px]',
} as const

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  size?: keyof typeof widths
}

/** A floating panel over the map: white, bordered, rounded, with a panel shadow. */
export function Panel({ size = 'md', className, ...props }: PanelProps) {
  return (
    <section
      className={cn(
        'flex max-h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-panel',
        widths[size],
        className,
      )}
      {...props}
    />
  )
}
