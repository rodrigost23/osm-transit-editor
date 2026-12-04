import { describe, expect, it } from 'vitest'
import { RouteChangeTracker } from '@/core/data/geojson'
import { type RouteSource } from '@/core/data/route'

const route = (tags: Record<string, string>): RouteSource => ({ id: 1, tags, lines: [[[0, 0], [1, 1]]] })

describe('RouteChangeTracker', () => {
  it('draws again when only the tags of a route change', () => {
    const tracker = new RouteChangeTracker()
    expect(tracker.next([route({ colour: '#ff0000' })])).not.toBeNull()
    expect(tracker.next([route({ colour: '#ff0000' })])).toBeNull()
    expect(tracker.next([route({ colour: '#0000ff' })])).not.toBeNull()
  })

  it('draws again when only the tags of the route master change', () => {
    const tracker = new RouteChangeTracker()
    const withMaster = (colour: string): RouteSource => ({ ...route({}), master: { id: 9, tags: { colour } } })
    expect(tracker.next([withMaster('#ff0000')])).not.toBeNull()
    expect(tracker.next([withMaster('#ff0000')])).toBeNull()
    expect(tracker.next([withMaster('#0000ff')])).not.toBeNull()
  })
})
