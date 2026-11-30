// Tag editing rules: validation shown while editing, the map of tags to send, and the diff shown before an upload.

/** One row of the tag editor. Keys and values are text as typed. */
export interface TagEntry {
  key: string
  value: string
}

/** The OSM API limits keys and values to this many characters. */
export const MAX_TAG_LENGTH = 255

export interface TagIssues {
  /** Blocks saving. */
  errors: string[]
  /** Shown above the save button. Saving still works. */
  warnings: string[]
}

/** Checks the rows and reports what would stop the save and what would change it. Blank rows are ignored. */
export function checkTags(entries: TagEntry[]): TagIssues {
  const errors: string[] = []
  const warnings: string[] = []
  const counts = new Map<string, number>()
  entries.forEach((entry, index) => {
    const row = index + 1
    if (entry.key === '' && entry.value === '') return
    const key = entry.key.trim()
    if (key === '') {
      warnings.push(`Row ${row} has no key and will not be saved.`)
    } else {
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const label = key === '' ? `Row ${row}` : `"${key.slice(0, 40)}"`
    if (key !== entry.key || entry.value.trim() !== entry.value) {
      warnings.push(`${label} has spaces at the start or end, which are removed on save.`)
    }
    if (key.length > MAX_TAG_LENGTH) errors.push(`A key is longer than ${MAX_TAG_LENGTH} characters.`)
    if (entry.value.trim().length > MAX_TAG_LENGTH) errors.push(`The value of ${label} is longer than ${MAX_TAG_LENGTH} characters.`)
  })
  for (const [key, count] of counts) {
    if (count > 1) warnings.push(`The key "${key}" appears ${count} times. The last value is saved.`)
  }
  return { errors, warnings }
}

/** The tags to send: keys and values trimmed, blank keys dropped, and the last of a repeated key kept. */
export function entriesToTags(entries: TagEntry[]): Record<string, string> {
  const tags: Record<string, string> = {}
  for (const entry of entries) {
    const key = entry.key.trim()
    if (key === '') continue
    tags[key] = entry.value.trim()
  }
  return tags
}

export interface TagDiff {
  added: { key: string; value: string }[]
  changed: { key: string; from: string; to: string }[]
  removed: { key: string; value: string }[]
}

/** What changes from `before` to `after`, sorted by key. Tags not listed in `after` are removed. */
export function tagDiff(before: Record<string, string>, after: Record<string, string>): TagDiff {
  const diff: TagDiff = { added: [], changed: [], removed: [] }
  for (const key of Object.keys(after).sort()) {
    if (!(key in before)) diff.added.push({ key, value: after[key] })
    else if (before[key] !== after[key]) diff.changed.push({ key, from: before[key], to: after[key] })
  }
  for (const key of Object.keys(before).sort()) {
    if (!(key in after)) diff.removed.push({ key, value: before[key] })
  }
  return diff
}

export function diffSize(diff: TagDiff): number {
  return diff.added.length + diff.changed.length + diff.removed.length
}

export function tagsEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  return diffSize(tagDiff(a, b)) === 0
}
