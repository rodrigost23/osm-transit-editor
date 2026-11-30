import type { Tags } from './drafts'

/** One tag key compared across the base the edit started from, the user's edit, and the server's current tags. */
export interface FieldMerge {
  key: string
  base: string | undefined
  mine: string | undefined
  theirs: string | undefined
  /** `same`: both sides agree. `mine`/`theirs`: only one side changed, so it is kept automatically. `conflict`: both changed differently. */
  kind: 'same' | 'mine' | 'theirs' | 'conflict'
}

/** The per-key comparison of a relation's edit against the server's copy. */
export function mergeFields(base: Tags, mine: Tags, theirs: Tags): FieldMerge[] {
  const keys = [...new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)])].sort()
  return keys.map((key) => {
    const b = base[key]
    const m = mine[key]
    const t = theirs[key]
    let kind: FieldMerge['kind']
    if (m === t) kind = 'same'
    else if (b === m) kind = 'theirs'
    else if (b === t) kind = 'mine'
    else kind = 'conflict'
    return { key, base: b, mine: m, theirs: t, kind }
  })
}

/** Builds the tags to save: automatic fields take the side that changed, and each conflict takes the user's choice. */
export function resolveTags(fields: FieldMerge[], choices: Record<string, 'mine' | 'theirs'>): Tags {
  const tags: Tags = {}
  for (const field of fields) {
    const value =
      field.kind === 'same' ? field.mine
      : field.kind === 'mine' ? field.mine
      : field.kind === 'theirs' ? field.theirs
      : choices[field.key] === 'theirs' ? field.theirs
      : field.mine
    if (value !== undefined) tags[field.key] = value
  }
  return tags
}
