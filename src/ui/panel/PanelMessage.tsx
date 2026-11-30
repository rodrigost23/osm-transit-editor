import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface PanelMessageProps {
  kind?: 'empty' | 'loading' | 'error'
  children: ReactNode
}

/** An empty, loading or error text inside the left column. */
export function PanelMessage({ kind = 'empty', children }: PanelMessageProps) {
  return (
    <p
      role={kind === 'error' ? 'alert' : kind === 'loading' ? 'status' : undefined}
      className={cn('px-4 py-3 text-[13px]', kind === 'error' ? 'text-danger' : 'text-ink-subtle')}
    >
      {children}
    </p>
  )
}
