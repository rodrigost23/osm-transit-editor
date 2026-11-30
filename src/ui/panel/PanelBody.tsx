import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface PanelBodyProps {
  /** Removes the padding, for lists whose rows carry their own. */
  flush?: boolean
  className?: string
  children: ReactNode
}

/** The scrolling middle of the left column. Groups inside are separated by space-y-5. */
export function PanelBody({ flush = false, className, children }: PanelBodyProps) {
  return <div className={cn('min-h-0 flex-1 overflow-y-auto overflow-x-hidden', !flush && 'px-4 py-3', className)}>{children}</div>
}
