// The tags a public transport route is expected to have, shown as standard fields in the tag editor.
// Every other tag stays in a free key/value list, untouched.
import type { TagEntry } from './tags'

export type FieldKind = 'text' | 'select' | 'colour'

export interface RouteField {
  key: string
  label: string
  /** Required fields are marked and a warning is shown when they are empty. The rest are recommended. */
  required: boolean
  kind: FieldKind
  /** The choices of a select field. The current value is added when it is not in the list. */
  options?: string[]
  placeholder?: string
}

const MODES = ['bus', 'trolleybus', 'train', 'subway', 'light_rail', 'tram', 'ferry', 'monorail', 'funicular', 'share_taxi']

export const ROUTE_FIELDS: RouteField[] = [
  { key: 'route', label: 'Mode', required: true, kind: 'select', options: MODES },
  { key: 'ref', label: 'Line reference', required: true, kind: 'text', placeholder: '1' },
  { key: 'name', label: 'Name', required: false, kind: 'text', placeholder: 'Subway 1: A => B' },
  { key: 'from', label: 'From', required: false, kind: 'text' },
  { key: 'to', label: 'To', required: false, kind: 'text' },
  { key: 'via', label: 'Via', required: false, kind: 'text' },
  { key: 'network', label: 'Network', required: false, kind: 'text' },
  { key: 'operator', label: 'Operator', required: false, kind: 'text' },
  { key: 'colour', label: 'Colour', required: false, kind: 'colour', placeholder: '#00a651' },
  { key: 'official_name', label: 'Official name', required: false, kind: 'text' },
  { key: 'interval', label: 'Interval', required: false, kind: 'text', placeholder: '10' },
  { key: 'duration', label: 'Duration', required: false, kind: 'text', placeholder: '00:45' },
  { key: 'opening_hours', label: 'Opening hours', required: false, kind: 'text', placeholder: 'Mo-Su 05:00-24:00' },
]

/** Tags with a single possible value. They are filled in on save and not shown in the editor. */
export const AUTO_TAGS: Record<string, string> = { type: 'route', 'public_transport:version': '2' }

const HIDDEN_KEYS = new Set([...ROUTE_FIELDS.map((field) => field.key), ...Object.keys(AUTO_TAGS)])

/** The tags to save: the edited ones, plus the automatic tags once something has been edited. */
export function withAutoTags(tags: Record<string, string>): Record<string, string> {
  return { ...tags, ...AUTO_TAGS }
}

/** Whether a tag shows a colour, so the editor can draw a swatch next to it. */
export function isColourKey(key: string): boolean {
  return key === 'colour' || key.startsWith('colour:')
}

/** Splits the tags into the standard fields (empty when absent) and the other tags, sorted by key. */
export function splitTags(tags: Record<string, string>): { fields: Record<string, string>; extra: TagEntry[] } {
  const fields: Record<string, string> = {}
  for (const field of ROUTE_FIELDS) fields[field.key] = tags[field.key] ?? ''
  const extra = Object.keys(tags)
    .filter((key) => !HIDDEN_KEYS.has(key))
    .sort()
    .map((key) => ({ key, value: tags[key] }))
  return { fields, extra }
}

/** The fields that have a value, then the other rows. An empty field means the tag is not set. */
export function joinTags(fields: Record<string, string>, extra: TagEntry[]): TagEntry[] {
  const set = ROUTE_FIELDS.filter((field) => fields[field.key]?.trim()).map((field) => ({ key: field.key, value: fields[field.key] }))
  return [...set, ...extra]
}

/** One warning for each required field that has no value. */
export function missingRequired(fields: Record<string, string>): string[] {
  return ROUTE_FIELDS.filter((field) => field.required && !fields[field.key]?.trim()).map((field) => `The required tag "${field.key}" is empty.`)
}
