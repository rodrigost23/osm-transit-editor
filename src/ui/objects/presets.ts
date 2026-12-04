// Presets for the OSM objects of a station: how each kind is recognised from its tags, and the fields
// that are worth showing for it. A field's value is translated when the value is a known code, and shown as
// written otherwise. Fields are read-only for now.
import type { Tags } from '@/core/osm/model'

export type ObjectKind = 'stop' | 'platform' | 'entrance'

export interface ObjectField {
  key: string
  label: string
  /** Human text for the values that have one. Other values are shown as written. */
  values?: Record<string, string>
}

export interface ObjectPreset {
  kind: ObjectKind
  label: string
  fields: ObjectField[]
}

const YES_NO_LIMITED: Record<string, string> = { yes: 'Yes', no: 'No', limited: 'Limited', designated: 'Designated' }
const YES_NO: Record<string, string> = { yes: 'Yes', no: 'No' }
const ENTRANCE_VALUES: Record<string, string> = {
  main: 'Main entrance',
  secondary: 'Secondary entrance',
  service: 'Service entrance',
  exit: 'Exit only',
  emergency: 'Emergency exit',
  yes: 'Entrance',
}

const ACCESS = [
  { key: 'wheelchair', label: 'Wheelchair accessible', values: YES_NO_LIMITED },
  { key: 'shelter', label: 'Shelter', values: YES_NO },
  { key: 'bench', label: 'Bench', values: YES_NO },
  { key: 'tactile_paving', label: 'Tactile paving', values: YES_NO },
]

export const PRESETS: Record<ObjectKind, ObjectPreset> = {
  stop: {
    kind: 'stop',
    label: 'Stop position',
    fields: [
      { key: 'name', label: 'Name' },
      { key: 'ref', label: 'Reference' },
      { key: 'bus', label: 'Bus', values: YES_NO },
      { key: 'train', label: 'Train', values: YES_NO },
      { key: 'subway', label: 'Subway', values: YES_NO },
      { key: 'tram', label: 'Tram', values: YES_NO },
      ...ACCESS,
    ],
  },
  platform: {
    kind: 'platform',
    label: 'Platform',
    fields: [{ key: 'name', label: 'Name' }, { key: 'ref', label: 'Reference' }, { key: 'level', label: 'Level' }, { key: 'layer', label: 'Layer' }, ...ACCESS],
  },
  entrance: {
    kind: 'entrance',
    label: 'Entrance',
    fields: [
      { key: 'name', label: 'Name' },
      { key: 'ref', label: 'Reference' },
      { key: 'entrance', label: 'Use', values: ENTRANCE_VALUES },
      { key: 'level', label: 'Level' },
      { key: 'layer', label: 'Layer' },
      { key: 'wheelchair', label: 'Wheelchair accessible', values: YES_NO_LIMITED },
    ],
  },
}

/** The kind of an object from its tags, or null when no preset recognises it. Entrances are checked first. */
export function presetOf(tags: Tags): ObjectPreset | null {
  if (tags.railway === 'subway_entrance' || tags.entrance !== undefined) return PRESETS.entrance
  if (tags.public_transport === 'platform' || tags.railway === 'platform') return PRESETS.platform
  if (tags.public_transport === 'stop_position' || tags.highway === 'bus_stop') return PRESETS.stop
  return null
}

/** A field's value as a person reads it: the translation when there is one, otherwise the value as written. */
export function fieldValue(field: ObjectField, value: string): string {
  return field.values?.[value] ?? value
}

export interface FieldRow {
  key: string
  label: string
  /** The value as written in OSM, or undefined when the tag is not set. */
  raw: string | undefined
  /** What to show for the value. */
  text: string
}

/** Every field of a preset, with its value from the tags. Unset fields are kept so the page shows what is missing. */
export function fieldRows(tags: Tags, preset: ObjectPreset): FieldRow[] {
  return preset.fields.map((field) => {
    const raw = tags[field.key]
    return { key: field.key, label: field.label, raw, text: raw === undefined ? '' : fieldValue(field, raw) }
  })
}
