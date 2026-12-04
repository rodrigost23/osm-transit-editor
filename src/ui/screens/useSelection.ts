// The selected line and object. Selecting a line also keeps the map view, the link and Back/Forward in step.
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { stationDetails, stationExtent } from '@/core/data/geojson'
import { type RouteSource, type Stop } from '@/core/data/route'
import { lineVariants, routeCentre } from '@/core/data/lines'
import { formatHash, parseSelection, type MapPosition, type Selection } from '@/core/map/position'
import { parseRefKey, type OsmRef, type RefKey } from '@/core/osm/model'
import { viewToReturnTo } from '@/core/map/return-view'
import type { MapTarget } from '@/ui/map/MapView'

export function useSelection(
  known: RouteSource[],
  viewRef: { readonly current: () => MapPosition | null },
  refreshItemRef: { readonly current: (id: number) => void },
  setTarget: (target: MapTarget) => void,
) {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  // The selected OSM object (a stop position, platform, entrance or stop area), by its RefKey. It stands on its own;
  // the selected route, when there is one, is only the context it was opened from. An object in the link opens at once.
  const [selectedObjectKey, setSelectedObjectKey] = useState<RefKey | null>(() => parseSelection(window.location.hash).object)
  // Whether the selected route's own page is open. Otherwise the line's page shows, with all its routes lit.
  const [routeOpen, setRouteOpen] = useState(false)
  // The id of the selected line, mirrored for the map's click handler. The view from when the line was opened.
  const selectedIdRef = useRef<number | null>(null)
  const savedViewRef = useRef<MapPosition | null>(null)

  const selectedRoute = known.find((route) => route.id === selectedId)
  const variants = selectedRoute ? lineVariants(known, selectedRoute.id) : []
  // Every change of the selected line goes through here. Closing it (← Lines, or a click on the empty map)
  // returns the map to the view saved when the line was opened.
  // Opening a line fetches it again, so its tags are current even when the saved copy is old.
  useEffect(() => {
    if (selectedId !== null) refreshItemRef.current(selectedId)
  }, [selectedId, refreshItemRef])
  const selectLine = useCallback((value: SetStateAction<number | null>) => {
    const next = typeof value === 'function' ? value(selectedIdRef.current) : value
    // Another line clears the object of the last one.
    if (next !== selectedIdRef.current) {
      setSelectedObjectKey(null)
      setRouteOpen(false)
    }
    selectedIdRef.current = next
    setSelectedId(next)
    if (next === null && savedViewRef.current) {
      setTarget({ ...savedViewRef.current, id: Date.now(), restore: true })
      savedViewRef.current = null
    }
  }, [setTarget])

  // Esc closes the selected object and leaves the line as it is.
  useEffect(() => {
    if (!selectedObjectKey) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setSelectedObjectKey(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [selectedObjectKey])

  // The line and object are kept in the hash. Opening a line or an object is a new history entry, so Back
  // returns to the list or the line. Closing an object is replaced, not pushed. Nothing is written when the hash already says so.
  useEffect(() => {
    const next: Selection = { line: selectedId, object: selectedObjectKey }
    const current = parseSelection(window.location.hash)
    if (current.line === next.line && current.object === next.object) return
    const view = viewRef.current()
    if (!view) return
    const hash = formatHash(view, next)
    const opening = next.object !== null && next.object !== current.object
    if (current.line !== next.line || opening) window.history.pushState(null, '', hash)
    else window.history.replaceState(null, '', hash)
  }, [selectedId, selectedObjectKey, viewRef])

  // Back and forward move between lines and objects that were opened from the list.
  useEffect(() => {
    const onPopState = () => {
      const { line, object } = parseSelection(window.location.hash)
      if (line !== selectedIdRef.current) selectLine(line)
      setSelectedObjectKey(object ?? null)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [selectLine])

  // Picking a line opens its card and moves the map to the middle of the line.
  const chooseLine = (group: RouteSource[]) => {
    savedViewRef.current = viewToReturnTo(savedViewRef.current, viewRef.current())
    setSelectedObjectKey(null)
    setRouteOpen(false)
    selectLine(group[0].id)
    const centre = routeCentre(group[0])
    if (centre) setTarget({ ...centre, zoom: 13, id: Date.now() })
  }


  // A click on empty map: no object, no line.
  const clearAll = useCallback(() => {
    setSelectedObjectKey(null)
    selectLine(null)
  }, [selectLine])

  const selectedObject: OsmRef | null = selectedObjectKey ? (parseRefKey(selectedObjectKey) ?? null) : null
  // A stop from a list or an issue: the map frames its station and its object page opens.
  const openStop = (stop: Stop) => {
    const bounds = selectedRoute ? stationExtent(selectedRoute, stop, stationDetails(variants, selectedRoute, stop)) : undefined
    setTarget({ lat: stop.lat, lon: stop.lon, zoom: 17, id: Date.now(), bounds })
    setSelectedObjectKey(stop.key)
  }
  return {
    selectedRoute,
    variants,
    selectedObject,
    selectedObjectKey,
    selectObject: setSelectedObjectKey,
    openStop,
    clearAll,
    selectLine,
    chooseLine,
    routeOpen,
    setRouteOpen,
  }
}
