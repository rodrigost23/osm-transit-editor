import type { ExpressionFilterSpecification, Map } from 'maplibre-gl'

// OpenFreeMap has no SLA, so the style stays replaceable from this one place.
// It only draws the background (streets and names); transit data comes from our own layer.
export const baseStyleUrl = 'https://tiles.openfreemap.org/styles/liberty'

// The transit points and the transit mode of the base style are drawn by the editor itself,
// so the base map must not show them a second time.
const transitClasses = ['bus', 'rail', 'railway', 'subway', 'tram', 'ferry_terminal']
const transitSubclasses = ['station', 'halt', 'stop', 'bus_stop', 'bus_station', 'tram_stop', 'subway', 'platform']

// Hides the base style's transit stops and stations. Other places stay.
export function hideBaseTransit(map: Map) {
  for (const layer of map.getStyle().layers) {
    const source = 'source-layer' in layer ? layer['source-layer'] : undefined
    if (layer.id === 'poi_transit') {
      map.setLayoutProperty(layer.id, 'visibility', 'none')
    } else if (source === 'poi') {
      const current = map.getFilter(layer.id)
      const exclude: unknown[] = ['all', ['!', ['in', ['get', 'class'], ['literal', transitClasses]]], ['!', ['in', ['get', 'subclass'], ['literal', transitSubclasses]]]]
      map.setFilter(layer.id, (current ? ['all', current, exclude] : exclude) as ExpressionFilterSpecification)
    }
  }
}
