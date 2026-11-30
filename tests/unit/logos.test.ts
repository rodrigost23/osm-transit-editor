import { describe, expect, it } from 'vitest'
import { findLogoFile, LOGO_IMAGE_ORIGINS, logoUrl, networkLogo, type FetchLike } from '@/core/data/logos'
import { MemoryStore } from '@/core/data/store'

type Claims = Record<string, unknown[]>
const item = (value: string | { id: string }, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value } } })

function wikidata(entities: Record<string, Claims>, calls: string[] = []): FetchLike {
  return async (url) => {
    calls.push(url)
    const ids = new URL(url).searchParams.get('ids')!.split('|')
    return { ok: true, json: async () => ({ entities: Object.fromEntries(ids.map((id) => [id, { claims: entities[id] ?? {} }])) }) }
  }
}

const rio: Record<string, Claims> = {
  Q1: { P154: [item('Icon 1.png')], P16: [item({ id: 'Q2' })] },
  Q2: { P154: [item('Old.svg'), item('New.svg', 'preferred')] },
}

describe('findLogoFile', () => {
  it('skips the line logo and follows the link to the network', async () => {
    expect(await findLogoFile({ wikidata: 'Q1' }, wikidata(rio))).toBe('New.svg')
  })

  it('uses the logo of the tagged network item as it is', async () => {
    expect(await findLogoFile({ 'network:wikidata': 'Q2', wikidata: 'Q1' }, wikidata(rio))).toBe('New.svg')
  })

  it('returns null when no network has a logo', async () => {
    expect(await findLogoFile({ wikidata: 'Q1' }, wikidata({ Q1: { P154: [item('Icon.png')] } }))).toBeNull()
    expect(await findLogoFile({}, wikidata(rio))).toBeNull()
  })
})

describe('networkLogo', () => {
  it('asks Wikidata once and then answers from the store', async () => {
    const calls: string[] = []
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q22' }
    const fetchFn = wikidata({ Q22: { P154: [item('A.svg')] } }, calls)
    expect(await networkLogo(tags, store, fetchFn)).toBe('A.svg')
    expect(await networkLogo(tags, store, fetchFn)).toBe('A.svg')
    expect(calls).toHaveLength(1)
  })

  it('remembers a miss for a week and asks again after that', async () => {
    const calls: string[] = []
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q33' }
    const fetchFn = wikidata({}, calls)
    let now = 0
    expect(await networkLogo(tags, store, fetchFn, () => now)).toBeNull()
    now = 6 * 24 * 3600_000
    await networkLogo(tags, store, fetchFn, () => now)
    expect(calls).toHaveLength(1)
    now = 8 * 24 * 3600_000
    await networkLogo(tags, store, fetchFn, () => now)
    expect(calls).toHaveLength(2)
  })

  it('does not cache a failed request', async () => {
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q44' }
    expect(await networkLogo(tags, store, async () => ({ ok: false, json: async () => ({}) }))).toBeNull()
    expect(await networkLogo(tags, store, wikidata({ Q44: { P154: [item('B.svg')] } }))).toBe('B.svg')
  })
})

describe('logoUrl', () => {
  it('asks Commons for the file at the given width', () => {
    expect(logoUrl('Logo MetroRio(2018)2.svg', 80)).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Logo%20MetroRio(2018)2.svg?width=80')
  })
})

describe('LOGO_IMAGE_ORIGINS', () => {
  it('allows the thumbnail host that a scaled logo is redirected to', () => {
    // Special:FilePath ends on thumb.wikimedia.org for a scaled image. Without it in img-src the logo is never shown.
    expect(LOGO_IMAGE_ORIGINS).toContain('https://thumb.wikimedia.org')
    expect(LOGO_IMAGE_ORIGINS).toContain(new URL(logoUrl('Logo MetroRio(2018)2.svg', 84)).origin)
  })
})
