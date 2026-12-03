import { describe, expect, it } from 'vitest'
import type { RouteMember, RouteSource } from '@/core/data/geojson'
import { checkStructure as checkIssues } from '@/core/osm/structure'

const checkStructure = (route: RouteSource) => {
  const issues = checkIssues(route)
  return { errors: issues.errors.map((issue) => issue.message), warnings: issues.warnings.map((issue) => issue.message) }
}

const route = (members?: RouteMember[]): RouteSource => ({ id: 1, tags: {}, lines: [], members })
const stop = (ref: number, role = 'stop', publicTransport = 'stop_position'): RouteMember => ({ type: 'node', ref, role, publicTransport })
const platform = (ref: number, role = 'platform'): RouteMember => ({ type: 'node', ref, role, publicTransport: 'platform' })
const track = (ref: number, role = '', nodes?: number[]): RouteMember => ({ type: 'way', ref, role, ...(nodes && { nodes }) })

describe('checkStructure', () => {
  it('accepts a route with stops first, then track', () => {
    const result = checkStructure(route([stop(1), platform(2), track(10), track(11, 'forward')]))
    expect(result.errors).toEqual([])
  })

  it('reports routes saved without their members as having no errors', () => {
    expect(checkStructure(route(undefined)).errors).toEqual([])
  })

  it('a stop or platform with an empty role', () => {
    const result = checkStructure(route([stop(1, ''), platform(2)]))
    expect(result.errors).toContain("Member has an empty or missing role (node 1).")
  })

  it('a role that does not match public_transport', () => {
    const result = checkStructure(route([stop(1, 'platform'), platform(2)]))
    expect(result.errors.some((message) => message.startsWith('Role does not match') && message.includes('node 1'))).toBe(true)
  })

  it('a stop_position role on a way', () => {
    const result = checkStructure(route([{ type: 'way', ref: 5, role: 'stop', publicTransport: 'stop_position' }, platform(2)]))
    expect(result.errors).toContain('stop_position must be a node (way 5).')
  })

  it('a stop after a way', () => {
    const result = checkStructure(route([stop(1), track(10), stop(2)]))
    expect(result.errors).toContain('Stop or platform comes after a way.')
  })

  it('fewer than two stops or platforms', () => {
    expect(checkStructure(route([stop(1), track(10)])).errors).toContain('Route has no stop or platform, or only one.')
    expect(checkStructure(route([track(10)])).errors).toContain('Route has no stop or platform, or only one.')
  })

  it('first stop exit-only or last stop entry-only', () => {
    const message = 'First stop or platform is exit-only, or last is entry-only.'
    expect(checkStructure(route([stop(1, 'stop_exit_only'), platform(2)])).errors).toContain(message)
    expect(checkStructure(route([stop(1), platform(2, 'platform_entry_only')])).errors).toContain(message)
    expect(checkStructure(route([stop(1, 'stop_entry_only'), platform(2, 'platform_exit_only')])).errors).not.toContain(message)
  })

  it('does not flag objects that were not loaded', () => {
    const result = checkStructure(route([{ type: 'node', ref: 1, role: 'stop' }, { type: 'node', ref: 2, role: 'platform' }]))
    expect(result.errors).toEqual([])
  })

  describe('X-11', () => {
    // Stops 1 and 2 sit at the two ends of the route; ways 10 and 11 meet at node 20.
    const ends = (first: number[], last: number[]) => route([stop(1), stop(2), track(10, '', first), track(11, '', last)])

    it('accepts ways that start and end on the stops', () => {
      expect(checkStructure(ends([1, 5, 20], [20, 6, 2])).warnings).toEqual([])
    })

    it('reports a last way that runs past the last stop', () => {
      const result = checkStructure(ends([1, 5, 20], [20, 6, 2, 7]))
      expect(result.warnings).toContain('Last way runs past the last stop (way 11).')
    })

    it('reports a first way that runs before the first stop', () => {
      const result = checkStructure(ends([7, 1, 5, 20], [20, 6, 2]))
      expect(result.warnings).toContain('First way runs past the first stop (way 10).')
    })

    it('reports a way that does not hold the stop', () => {
      const result = checkStructure(ends([1, 5, 20], [20, 6, 8]))
      expect(result.warnings).toContain('Last way does not hold the last stop (way 11).')
    })

    it('checks a single way by its ends', () => {
      expect(checkStructure(route([stop(1), stop(2), track(10, '', [1, 5, 2])])).warnings).toEqual([])
      expect(checkStructure(route([stop(1), stop(2), track(10, '', [1, 5, 2, 9])])).warnings).toContain('Last way runs past the last stop (way 10).')
    })

    it('skips ways that were not loaded', () => {
      expect(checkStructure(route([stop(1), stop(2), track(10, '', []), track(11, '', [])])).warnings).toEqual([])
    })
  })
})
