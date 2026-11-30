import type { Entry, Store } from './store'

// A network's logo comes from Wikidata (P154, "logo image") and is shown from Wikimedia Commons.
// OSM only gives the Wikidata item of the network when it is tagged, or of the line, whose own
// P154 is the line's icon and is never used. From a line the lookup follows the item's links
// to a network and takes the logo of that.

export { LOGO_IMAGE_ORIGINS } from './logo-origins'

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php'
const COMMONS_FILE = 'https://commons.wikimedia.org/wiki/Special:FilePath/'
/** Properties that lead from a line to its network: transport network, part of, operator, owned by. */
const NETWORK_LINKS = ['P16', 'P361', 'P137', 'P127'] as const
const MAX_LEVELS = 3
const FOUND_TTL_MS = 30 * 24 * 3600_000
const MISSING_TTL_MS = 7 * 24 * 3600_000

interface Claim {
  rank?: string
  mainsnak?: { datavalue?: { value?: unknown } }
}
type Claims = Record<string, Claim[] | undefined>

/** The Wikidata item ids in a QID-shaped tag value, or undefined. */
function qid(value: string | undefined): string | undefined {
  return value && /^Q[1-9]\d*$/.test(value.trim()) ? value.trim() : undefined
}

function claimValues(claims: Claims, property: string): unknown[] {
  return (claims[property] ?? []).filter((claim) => claim.rank !== 'deprecated').map((claim) => claim.mainsnak?.datavalue?.value)
}

function linkedItems(claims: Claims, property: string): string[] {
  return claimValues(claims, property).flatMap((value) => {
    const id = (value as { id?: unknown } | undefined)?.id
    return typeof id === 'string' ? [id] : []
  })
}

/** The logo file of an item: the preferred one, else the first. */
function logoFile(claims: Claims): string | undefined {
  const logos = (claims.P154 ?? []).filter((claim) => claim.rank !== 'deprecated' && typeof claim.mainsnak?.datavalue?.value === 'string')
  const best = logos.find((claim) => claim.rank === 'preferred') ?? logos[0]
  return best?.mainsnak?.datavalue?.value as string | undefined
}

export type FetchLike = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>

async function fetchClaims(ids: string[], fetchFn: FetchLike): Promise<Record<string, Claims>> {
  const url = `${WIKIDATA_API}?action=wbgetentities&props=claims&format=json&origin=*&ids=${ids.join('|')}`
  const response = await fetchFn(url)
  if (!response.ok) throw new Error('Wikidata request failed')
  const body = (await response.json()) as { entities?: Record<string, { claims?: Claims }> }
  const result: Record<string, Claims> = {}
  for (const [id, entity] of Object.entries(body.entities ?? {})) result[id] = entity.claims ?? {}
  return result
}

/**
 * The logo file of a network, or null when none is found. The network item is used as it is.
 * From the line item the search goes through the links to a network, up to a few levels,
 * and the line's own logo is skipped.
 */
export async function findLogoFile(tags: Record<string, string>, fetchFn: FetchLike): Promise<string | null> {
  const network = qid(tags['network:wikidata'])
  const line = qid(tags.wikidata)
  const seen = new Set<string>()
  let level: string[] = network ? [network] : line ? [line] : []
  const skipFirst = !network
  for (let depth = 0; level.length > 0 && depth <= MAX_LEVELS; depth++) {
    const ids = level.filter((id) => !seen.has(id))
    ids.forEach((id) => seen.add(id))
    if (ids.length === 0) break
    const entities = await fetchClaims(ids, fetchFn)
    const next: string[] = []
    for (const id of ids) {
      const claims = entities[id] ?? {}
      if (!(skipFirst && depth === 0)) {
        const file = logoFile(claims)
        if (file) return file
      }
      for (const property of NETWORK_LINKS) next.push(...linkedItems(claims, property))
    }
    level = next
  }
  return null
}

/** The address of a Commons file as an image at the given width in pixels. */
export function logoUrl(file: string, width: number): string {
  return `${COMMONS_FILE}${encodeURIComponent(file)}?width=${width}`
}

/** The cache key for the logo of the given tags, or undefined when they carry no Wikidata item. */
function cacheKey(tags: Record<string, string>): string | undefined {
  const network = qid(tags['network:wikidata'])
  const line = qid(tags.wikidata)
  return network ? `logo:n:${network}` : line ? `logo:l:${line}` : undefined
}

const pending = new Map<string, Promise<string | null>>()

/**
 * The logo file for the tags of a line or network, cached in the store. Found logos are kept
 * 30 days, misses 7. Resolves to null when there is no logo or Wikidata cannot be reached.
 */
export function networkLogo(tags: Record<string, string>, store: Store, fetchFn: FetchLike, now: () => number = Date.now): Promise<string | null> {
  const key = cacheKey(tags)
  if (!key) return Promise.resolve(null)
  const running = pending.get(key)
  if (running) return running
  const job = (async () => {
    const cached: Entry | undefined = await store.get(key).catch(() => undefined)
    const file = cached?.value
    if (cached && (typeof file === 'string' || file === null)) {
      const age = now() - cached.savedAt
      if (age < (file === null ? MISSING_TTL_MS : FOUND_TTL_MS)) return file
    }
    try {
      const found = await findLogoFile(tags, fetchFn)
      await store.set(key, { value: found, savedAt: now() }).catch(() => undefined)
      return found
    } catch {
      return typeof file === 'string' ? file : null
    }
  })().finally(() => pending.delete(key))
  pending.set(key, job)
  return job
}
