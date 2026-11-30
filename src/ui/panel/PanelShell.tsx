import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Panel } from '@/ui/components/Panel'
import { PANEL_WIDTH } from './constants'

export interface PanelShellProps {
  /** Names the column for assistive technology. */
  label: string
  header: ReactNode
  footer?: ReactNode
  /** Fills the height of the map instead of sizing to the content. */
  fill?: boolean
  children: ReactNode
}

/** The one container of the left column. Every view renders its content inside it. */
export function PanelShell({ label, header, footer, fill = false, children }: PanelShellProps) {
  return (
    <div
      className={cn(
        'absolute top-3 left-3 z-10 flex min-h-0 max-h-[calc(100%-24px)] max-w-[calc(100%-24px)] flex-col',
        fill && 'h-[calc(100%-24px)]',
      )}
      style={{ width: PANEL_WIDTH }}
    >
      <Panel aria-label={label} className="h-full w-full max-h-full">
        {header}
        {children}
        {footer}
      </Panel>
    </div>
  )
}
