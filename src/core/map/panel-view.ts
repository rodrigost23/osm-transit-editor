// Which view the left column shows. Derived from the selection, so no view can be left stale.

export type PanelView = 'lines' | 'line' | 'station' | 'changes'

export interface PanelState {
  /** A line is selected and its route was found in the loaded routes. */
  hasLine: boolean
  /** A station is selected and belongs to the selected route. */
  hasStation: boolean
  changesOpen: boolean
  pendingCount: number
}

export function resolvePanelView(state: PanelState): PanelView {
  if (state.changesOpen && state.pendingCount > 0) return 'changes'
  if (state.hasLine && state.hasStation) return 'station'
  if (state.hasLine) return 'line'
  return 'lines'
}

/** What the Back button of a view does. The lines view has no back. */
export type BackAction = 'close-changes' | 'close-station' | 'close-line' | null

export function backAction(view: PanelView): BackAction {
  switch (view) {
    case 'changes':
      return 'close-changes'
    case 'station':
      return 'close-station'
    case 'line':
      return 'close-line'
    default:
      return null
  }
}
