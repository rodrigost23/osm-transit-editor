import type { ReactNode } from 'react'
import { Panel } from './Panel'

export interface DialogProps {
  /** The id of the element that names the dialog. */
  labelledBy: string
  onEscape?: () => void
  children: ReactNode
}

/** A modal card over a dimmed page. Escape calls onEscape. */
export function Dialog({ labelledBy, onEscape, children }: DialogProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-3" onKeyDown={(event) => event.key === 'Escape' && onEscape?.()}>
      <Panel role="dialog" aria-modal="true" aria-labelledby={labelledBy} className="w-[360px] max-w-full">
        {children}
      </Panel>
    </div>
  )
}
