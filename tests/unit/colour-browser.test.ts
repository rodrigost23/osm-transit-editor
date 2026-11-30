import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveColour } from '@/core/data/colour'

// Node has no DOM, so the browser path of resolveColour is driven by a canvas that parses colours
// the way a browser does: a valid value is stored in a normalised form, an invalid one is ignored.
let normalise: (value: string) => string | null = () => null
let hasContext = true

const ctx = {
  value: '',
  set fillStyle(next: string) {
    const resolved = normalise(next)
    if (resolved !== null) this.value = resolved
  },
  get fillStyle() {
    return this.value
  },
}

vi.stubGlobal('document', { createElement: () => ({ getContext: () => (hasContext ? ctx : null) }) })

afterEach(() => {
  hasContext = true
})

const browser = (table: Record<string, string>) => {
  normalise = (value) => {
    if (value === 'throws') throw new Error('bad canvas')
    return table[value] ?? null
  }
}

describe('resolveColour in a browser', () => {
  it('turns a named colour into hex', () => {
    browser({ steelblue: '#4682b4' })
    expect(resolveColour('steelblue')).toEqual({ colour: '#4682b4', valid: true })
  })

  it('turns rgb() and rgba() with alpha into hex', () => {
    browser({ 'rgb(255, 0, 0)': 'rgb(255, 0, 0)', 'rgba(10, 20, 30, 0.5)': 'rgba(10, 20, 30, 0.5)', 'rgb(1, 2, 3)': 'rgb(1, 2, 3)' })
    expect(resolveColour('rgb(255, 0, 0)').colour).toBe('#ff0000')
    expect(resolveColour('rgba(10, 20, 30, 0.5)').colour).toBe('#0a141e')
    expect(resolveColour('rgb(1, 2, 3)').colour).toBe('#010203')
  })

  it('rejects a fully transparent colour', () => {
    browser({ 'rgba(0, 0, 0, 0)': 'rgba(0, 0, 0, 0)' })
    expect(resolveColour('rgba(0, 0, 0, 0)')).toEqual({ colour: '#8a8a8a', valid: false })
  })

  it('rejects a colour the browser reports in a form it cannot convert', () => {
    browser({ 'color(srgb 1 0 0)': 'color(srgb 1 0 0)' })
    expect(resolveColour('color(srgb 1 0 0)').valid).toBe(false)
  })

  it('rejects a value the browser does not know', () => {
    browser({})
    expect(resolveColour('nonsense')).toEqual({ colour: '#8a8a8a', valid: false })
  })

  it('falls back to grey when the canvas throws', () => {
    browser({})
    expect(resolveColour('throws').valid).toBe(false)
  })

  it('falls back to grey when no canvas context is available', () => {
    hasContext = false
    expect(resolveColour('purple-ish-unknown').valid).toBe(false)
  })
})
