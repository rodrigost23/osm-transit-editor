import { describe, expect, it } from 'vitest'
import { isRailMode, RAIL_MODE_FILTER } from '@/core/data/modes'
import { modeName } from '@/core/data/geojson'

describe('rail modes', () => {
  it('accepts the rail route tags and rejects the others', () => {
    for (const mode of ['subway', 'light_rail', 'tram', 'train', 'monorail']) expect(isRailMode(mode)).toBe(true)
    for (const mode of ['bus', 'ferry', '', undefined]) expect(isRailMode(mode)).toBe(false)
  })

  it('matches every rail tag in one Overpass filter', () => {
    expect(RAIL_MODE_FILTER).toBe('["route"~"^(subway|light_rail|tram|train|monorail)$"]')
  })

  it('names the modes and shows unknown values as they are', () => {
    expect(modeName('monorail')).toBe('Monorail')
    expect(modeName('funicular')).toBe('funicular')
  })
})
