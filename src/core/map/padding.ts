// Map padding that keeps a target clear of the floating panel on the left.

/** Width of the left column (400px) plus its 12px inset and an 18px margin. Keep in sync with PANEL_WIDTH in src/ui/panel/constants.ts. */
export const PANEL_CLEARANCE = 430

/** Below this width the panel covers the map, so no left padding is applied. */
export const NARROW_WIDTH = 768

export interface CameraPadding {
  top: number
  bottom: number
  left: number
  right: number
}

/** Padding for a camera move: the panel's width on the left on wide screens, a plain margin otherwise. */
export function cameraPadding(viewportWidth: number): CameraPadding {
  const left = viewportWidth >= NARROW_WIDTH ? PANEL_CLEARANCE : 16
  return { top: 16, bottom: 16, left, right: 16 }
}

/** No padding, for returning to a view exactly as it was saved. */
export const NO_PADDING: CameraPadding = { top: 0, bottom: 0, left: 0, right: 0 }
