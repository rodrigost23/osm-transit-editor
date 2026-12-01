import { describe, expect, it } from 'vitest'
import { findLogoFile, LOGO_IMAGE_ORIGINS, logoUrl, networkLogo, revalidateLogos, type FetchLike } from '@/core/data/logos'
import { MemoryStore, type Store } from '@/core/data/store'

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

describe('symbol lookup', () => {
  const withIcon: Record<string, Claims> = {
    Q1: { P154: [item('Full.svg')], P2910: [item('Icon.svg')], P16: [item({ id: 'Q2' })] },
    Q2: { P154: [item('NetworkFull.svg')], P2910: [item('NetworkIcon.svg')] },
  }

  it('finds the P2910 icon of the network, not its full logo', async () => {
    expect(await findLogoFile({ wikidata: 'Q1' }, wikidata(withIcon), 'P2910')).toBe('NetworkIcon.svg')
  })

  it('returns null for the icon of a line item that has no network icon', async () => {
    expect(await findLogoFile({ wikidata: 'Q1' }, wikidata({ Q1: { P2910: [item('Own.svg')] } }), 'P2910')).toBeNull()
  })

  it('keeps the symbol and the logo apart in the store', async () => {
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q2' }
    const fetchFn = wikidata(withIcon)
    expect(await networkLogo(tags, store, fetchFn)).toBe('NetworkFull.svg')
    expect(await networkLogo(tags, store, fetchFn, Date.now, 'P2910')).toBe('NetworkIcon.svg')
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

describe('findLogoFile edge cases', () => {
  it('ignores tags that are not Wikidata item ids', async () => {
    const calls: string[] = []
    expect(await findLogoFile({ 'network:wikidata': 'Qx', wikidata: 'Q0' }, wikidata(rio, calls))).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('skips deprecated logos and links, and links without an id', async () => {
    const claims: Record<string, Claims> = {
      Q1: { P154: [item('Old.svg', 'deprecated')], P16: [item({ id: 'Q2' }, 'deprecated'), item('Q9'), item({ id: 7 as unknown as string })] },
      Q2: { P154: [item('Dep.svg', 'deprecated')] },
    }
    expect(await findLogoFile({ wikidata: 'Q1' }, wikidata(claims))).toBeNull()
  })

  it('follows a chain of links and gives up after the last level', async () => {
    const chain: Record<string, Claims> = {
      Q1: { P16: [item({ id: 'Q2' })] },
      Q2: { P361: [item({ id: 'Q3' })] },
      Q3: { P137: [item({ id: 'Q4' })] },
      Q4: { P127: [item({ id: 'Q5' })] },
      Q5: { P154: [item('Deep.svg')] },
    }
    expect(await findLogoFile({ wikidata: 'Q1' }, wikidata(chain))).toBeNull()
    expect(await findLogoFile({ wikidata: 'Q1' }, wikidata({ ...chain, Q4: { P127: [item({ id: 'Q5' })], P154: [item('Near.svg')] } }))).toBe('Near.svg')
  })

  it('does not loop on links that point back, and does not ask for the same item twice', async () => {
    const cycle: Record<string, Claims> = { Q1: { P16: [item({ id: 'Q2' })] }, Q2: { P16: [item({ id: 'Q1' })] } }
    const calls: string[] = []
    expect(await findLogoFile({ wikidata: 'Q1' }, wikidata(cycle, calls))).toBeNull()
    expect(calls).toHaveLength(2)
  })

  it('handles a response without entities or claims', async () => {
    const empty: FetchLike = async () => ({ ok: true, json: async () => ({ entities: { Q1: {} } }) })
    expect(await findLogoFile({ 'network:wikidata': 'Q1' }, empty)).toBeNull()
    const none: FetchLike = async () => ({ ok: true, json: async () => ({}) })
    expect(await findLogoFile({ 'network:wikidata': 'Q1' }, none)).toBeNull()
  })

  it('throws when Wikidata answers with an error', async () => {
    await expect(findLogoFile({ 'network:wikidata': 'Q1' }, async () => ({ ok: false, json: async () => ({}) }))).rejects.toThrow('Wikidata request failed')
  })
})

describe('networkLogo edge cases', () => {
  it('has no logo to look up for tags without a Wikidata item', async () => {
    expect(await networkLogo({ wikidata: 'nope' }, new MemoryStore(10), wikidata(rio))).toBeNull()
  })

  it('asks again once a found logo is older than 30 days', async () => {
    const calls: string[] = []
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q55' }
    const fetchFn = wikidata({ Q55: { P154: [item('C.svg')] } }, calls)
    await networkLogo(tags, store, fetchFn, () => 0)
    expect(await networkLogo(tags, store, fetchFn, () => 31 * 24 * 3600_000)).toBe('C.svg')
    expect(calls).toHaveLength(2)
  })

  it('keeps a remembered miss without asking Wikidata again', async () => {
    const calls: string[] = []
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q56' }
    await networkLogo(tags, store, wikidata({}, calls), () => 0)
    expect(await networkLogo(tags, store, wikidata({}, calls), () => 1000)).toBeNull()
    expect(calls).toHaveLength(1)
  })

  it('answers from the cache when Wikidata cannot be reached', async () => {
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q57' }
    await networkLogo(tags, store, wikidata({ Q57: { P154: [item('D.svg')] } }), () => 0)
    const down: FetchLike = async () => ({ ok: false, json: async () => ({}) })
    expect(await networkLogo(tags, store, down, () => 31 * 24 * 3600_000)).toBe('D.svg')
  })

  it('treats a store that fails as an empty cache', async () => {
    const broken = { get: async () => { throw new Error('closed') }, set: async () => { throw new Error('full') } } as unknown as Store
    const tags = { 'network:wikidata': 'Q58' }
    expect(await networkLogo(tags, broken, wikidata({ Q58: { P154: [item('E.svg')] } }))).toBe('E.svg')
  })

  it('shares one request between callers that ask at the same time', async () => {
    const calls: string[] = []
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q59' }
    const fetchFn = wikidata({ Q59: { P154: [item('F.svg')] } }, calls)
    const results = await Promise.all([networkLogo(tags, store, fetchFn), networkLogo(tags, store, fetchFn)])
    expect(results).toEqual(['F.svg', 'F.svg'])
    expect(calls).toHaveLength(1)
  })
})

describe('networkLogo revalidation', () => {
  it('asks again for a logo saved before a revalidation, even when it is fresh', async () => {
    const calls: string[] = []
    const store = new MemoryStore(10)
    const tags = { 'network:wikidata': 'Q57' }
    const fetchFn = wikidata({ Q57: { P154: [item('D.svg')] } }, calls)
    await networkLogo(tags, store, fetchFn, () => 5)
    try {
      revalidateLogos(10)
      expect(await networkLogo(tags, store, fetchFn, () => 6)).toBe('D.svg')
      expect(calls).toHaveLength(2)
    } finally {
      revalidateLogos(0)
    }
  })
})
