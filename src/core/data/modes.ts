/** The values of the route tag that the editor draws: the rail modes of OpenStreetMap. */
export const RAIL_MODES = ['subway', 'light_rail', 'tram', 'train', 'monorail'] as const

/** Whether a route tag value is one of the rail modes. */
export function isRailMode(mode: string | undefined): boolean {
  return (RAIL_MODES as readonly string[]).includes(mode ?? '')
}

/** The Overpass tag filter that matches the rail modes, as a regular expression on `route`. */
export const RAIL_MODE_FILTER = `["route"~"^(${RAIL_MODES.join('|')})$"]`
