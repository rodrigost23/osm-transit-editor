export type MapItemKind = 'stop' | 'platform' | 'entrance' | 'stairs' | 'elevator' | 'area' | 'other'

/**
 * Where an item stands: in the route being edited, in another route of the line, in the station but not used by this
 * line, or expected but not loaded.
 */
export type MapItemState = 'route' | 'other' | 'unused' | 'missing'

/** The kind of a stop area member, from its kind text. */
export function itemKindOf(kind: string | undefined): MapItemKind {
  if (kind === 'Stop position') return 'stop'
  if (kind === 'Platform') return 'platform'
  if (kind === 'Entrance') return 'entrance'
  if (kind === 'Stairs') return 'stairs'
  if (kind === 'Elevator') return 'elevator'
  return 'other'
}
