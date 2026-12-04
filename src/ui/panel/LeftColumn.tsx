import type { ReactNode } from 'react'
import type { PanelView } from '@/core/map/panel-view'

export interface LeftColumnProps {
  view: PanelView
  lines: ReactNode
  line: ReactNode
  station: ReactNode
  object: ReactNode
  changes: ReactNode
}

/** Shows the panel of the current view. */
export function LeftColumn({ view, lines, line, station, object, changes }: LeftColumnProps) {
  switch (view) {
    case 'lines':
      return lines
    case 'line':
      return line
    case 'station':
      return station
    case 'object':
      return object
    case 'changes':
      return changes
  }
}
