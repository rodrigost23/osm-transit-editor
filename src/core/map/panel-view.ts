// Which view the left column shows. Derived from the selection, so no view can be left stale.

export type PanelView = 'lines' | 'line' | 'object' | 'changes'

export interface PanelState {
  /** A line is selected and its route was found in the loaded routes. */
  hasLine: boolean
  /** An object (a stop, platform, entrance or stop area) is selected. */
  hasObject?: boolean
  changesOpen: boolean
  pendingCount: number
}

export function resolvePanelView(state: PanelState): PanelView {
  if (state.changesOpen && state.pendingCount > 0) return 'changes'
  // An object page stands on its own: the line it was opened from is only context.
  if (state.hasObject) return 'object'
  if (state.hasLine) return 'line'
  return 'lines'
}

/** What the Back button of a view does. The lines view has no back. */
export type BackAction = 'close-changes' | 'close-object' | 'close-line' | null

export function backAction(view: PanelView): BackAction {
  switch (view) {
    case 'changes':
      return 'close-changes'
    case 'object':
      return 'close-object'
    case 'line':
      return 'close-line'
    default:
      return null
  }
}
