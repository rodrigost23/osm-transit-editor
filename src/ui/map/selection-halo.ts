// The ring or outline around the selected object: one source and two layers, fed only by the selection.
import type * as maplibregl from 'maplibre-gl'
import { EMPTY_HALO, type HaloCollection } from '@/core/map/halo'

export const HALO_SOURCE_ID = 'selection-halo'
const HALO_RING_ID = 'selection-halo-ring'
const HALO_OUTLINE_ID = 'selection-halo-outline'
// The accent colour of the design tokens.
const ACCENT = '#2457d6'

/** Adds the halo source and layers, drawn under `before` (the labels) and above the lines and stations. */
export function addHalo(map: maplibregl.Map, before: string | undefined, data: HaloCollection = EMPTY_HALO): void {
  if (map.getSource(HALO_SOURCE_ID)) return
  map.addSource(HALO_SOURCE_ID, { type: 'geojson', data })
  map.addLayer(
    {
      id: HALO_OUTLINE_ID,
      type: 'line',
      source: HALO_SOURCE_ID,
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ACCENT, 'line-width': 5, 'line-opacity': 0.55 },
    },
    before,
  )
  map.addLayer(
    {
      id: HALO_RING_ID,
      type: 'circle',
      source: HALO_SOURCE_ID,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: { 'circle-radius': 14, 'circle-color': ACCENT, 'circle-opacity': 0.12, 'circle-stroke-color': ACCENT, 'circle-stroke-width': 2.5 },
    },
    before,
  )
}

/** Replaces the halo with the shape of the current selection. */
export function setHalo(map: maplibregl.Map, data: HaloCollection): void {
  map.getSource<maplibregl.GeoJSONSource>(HALO_SOURCE_ID)?.setData(data)
}
