import type { MapPosition } from './position'

/**
 * The view to return to when a line is closed. It is the view from when the first line was opened,
 * so moving on to another line keeps it. Null when there is no view to return to.
 */
export function viewToReturnTo(saved: MapPosition | null, current: MapPosition | null): MapPosition | null {
  return saved ?? current
}
