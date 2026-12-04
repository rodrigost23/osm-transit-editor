import { describe, expect, it } from 'vitest'
import type { RouteSource } from '@/core/data/route'
import { routeLabel } from '@/ui/format'
import { groupVariants, reverseVariant } from '@/ui/panel/line/variants'

function route(id: number, tags: Record<string, string>): RouteSource {
  return { id, tags } as unknown as RouteSource
}

describe('routeLabel', () => {
  it('uses the name when no other route shares it', () => {
    const a = route(1, { name: 'A', from: 'X', to: 'Y' })
    const b = route(2, { name: 'B', from: 'Y', to: 'X' })
    expect(routeLabel(a, [a, b])).toMatchObject({ text: 'A', rule: 'name' })
  })
  it('uses from and to when names are equal', () => {
    const a = route(1, { name: 'L', from: 'X', to: 'Y' })
    const b = route(2, { name: 'L', from: 'Y', to: 'X' })
    expect(routeLabel(a, [a, b])).toMatchObject({ text: 'X → Y', rule: 'ends' })
  })
  it('uses via when name and ends are equal', () => {
    const a = route(1, { name: 'L', from: 'X', to: 'Y', via: 'P' })
    const b = route(2, { name: 'L', from: 'X', to: 'Y', via: 'Q' })
    expect(routeLabel(a, [a, b])).toMatchObject({ text: 'X → Y via P', rule: 'via' })
  })
  it('falls back to the id when nothing differs or nothing is tagged', () => {
    const a = route(1, { name: 'L', from: 'X', to: 'Y' })
    const b = route(2, { name: 'L', from: 'X', to: 'Y' })
    expect(routeLabel(a, [a, b])).toMatchObject({ text: 'Route 1', rule: 'id' })
    expect(routeLabel(route(3, {}))).toMatchObject({ text: 'Route 3', rule: 'id' })
  })
  it('keeps a circular route readable', () => {
    const a = route(1, { name: 'L', from: 'X', to: 'X' })
    const b = route(2, { name: 'L', from: 'X', to: 'Y' })
    expect(routeLabel(a, [a, b]).text).toBe('X → X')
  })
})

describe('variants', () => {
  const a = route(1, { from: 'X', to: 'Y' })
  const b = route(2, { from: 'Y', to: 'X' })
  const c = route(3, { from: 'Z', to: 'W' })
  it('finds the opposite route by its from and to', () => {
    expect(reverseVariant([a, b, c], a)).toBe(b)
    expect(reverseVariant([a, c], a)).toBeNull()
  })
  it('groups both directions together', () => {
    const groups = groupVariants([a, b, c])
    expect(groups.map((group) => group.routes.length)).toEqual([2, 1])
  })
})
