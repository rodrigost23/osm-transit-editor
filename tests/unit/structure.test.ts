import { describe, expect, it } from 'vitest'
import type { RouteMember, RouteSource } from '@/core/data/geojson'
import { checkStructure } from '@/core/osm/structure'

const route = (members?: RouteMember[]): RouteSource => ({ id: 1, tags: {}, lines: [], members })
const stop = (ref: number, role = 'stop', publicTransport = 'stop_position'): RouteMember => ({ type: 'node', ref, role, publicTransport })
const platform = (ref: number, role = 'platform'): RouteMember => ({ type: 'node', ref, role, publicTransport: 'platform' })
const track = (ref: number, role = ''): RouteMember => ({ type: 'way', ref, role })

describe('checkStructure', () => {
  it('accepts a route with stops first, then track', () => {
    const result = checkStructure(route([stop(1), platform(2), track(10), track(11, 'forward')]))
    expect(result.errors).toEqual([])
  })

  it('reports routes saved without their members as having no errors', () => {
    expect(checkStructure(route(undefined)).errors).toEqual([])
  })

  it('X-01: a stop or platform with an empty role', () => {
    const result = checkStructure(route([stop(1, ''), platform(2)]))
    expect(result.errors).toContain("X-01: Member has an empty or missing role (node 1).")
  })

  it('X-02: a role that does not match public_transport', () => {
    const result = checkStructure(route([stop(1, 'platform'), platform(2)]))
    expect(result.errors.some((message) => message.startsWith("X-02:") && message.includes('node 1'))).toBe(true)
  })

  it('X-03: a stop_position role on a way', () => {
    const result = checkStructure(route([{ type: 'way', ref: 5, role: 'stop', publicTransport: 'stop_position' }, platform(2)]))
    expect(result.errors).toContain('X-03: stop_position must be a node (way 5).')
  })

  it('X-06: a stop after a way', () => {
    const result = checkStructure(route([stop(1), track(10), stop(2)]))
    expect(result.errors).toContain('X-06: Stop or platform comes after a way.')
  })

  it('X-07: fewer than two stops or platforms', () => {
    expect(checkStructure(route([stop(1), track(10)])).errors).toContain('X-07: Route has no stop or platform, or only one.')
    expect(checkStructure(route([track(10)])).errors).toContain('X-07: Route has no stop or platform, or only one.')
  })

  it('X-10: first stop exit-only or last stop entry-only', () => {
    const message = 'X-10: First stop or platform is exit-only, or last is entry-only.'
    expect(checkStructure(route([stop(1, 'stop_exit_only'), platform(2)])).errors).toContain(message)
    expect(checkStructure(route([stop(1), platform(2, 'platform_entry_only')])).errors).toContain(message)
    expect(checkStructure(route([stop(1, 'stop_entry_only'), platform(2, 'platform_exit_only')])).errors).not.toContain(message)
  })

  it('does not flag objects that were not loaded', () => {
    const result = checkStructure(route([{ type: 'node', ref: 1, role: 'stop' }, { type: 'node', ref: 2, role: 'platform' }]))
    expect(result.errors).toEqual([])
  })
})
