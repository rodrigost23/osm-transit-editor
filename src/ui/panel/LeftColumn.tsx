import type { ReactNode } from 'react'
import type { PanelView } from '@/core/map/panel-view'

export interface LeftColumnProps {
  view: PanelView
  lines: ReactNode
  line: ReactNode
  station: ReactNode
}

/** Shows the panel of the current view. The changes view is drawn by the history bar. */
export function LeftColumn({ view, lines, line, station }: LeftColumnProps) {
  switch (view) {
    case 'lines':
      return lines
    case 'line':
      return line
    case 'station':
      return station
    case 'changes':
      return null
  }
}
