// The selected line and station. Selecting a line also keeps the map view, the link and Back/Forward in step.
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
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null)
  // The selected OSM object (a stop position, platform or entrance), by its RefKey. It stands on its own;
  // the selected route, when there is one, is only the context it was opened from.
  const [selectedObjectKey, setSelectedObjectKey] = useState<RefKey | null>(() => {
    const { station, object } = parseSelection(window.location.hash)
    // An object in the link opens at once, unless it waits for its station.
    return station ? null : (object ?? null)
  })
  // Whether the selected route's own page is open. Otherwise the line's page shows, with all its routes lit.
  const [routeOpen, setRouteOpen] = useState(false)
  // The id of the selected line, mirrored for the map's click handler. The view from when the line was opened.
  const selectedIdRef = useRef<number | null>(null)
  const savedViewRef = useRef<MapPosition | null>(null)
  // The station named in the link, kept until its line is loaded.
  const pendingStation = useRef<string | null>(parseSelection(window.location.hash).station)
  const pendingObject = useRef<RefKey | null>(parseSelection(window.location.hash).station ? (parseSelection(window.location.hash).object ?? null) : null)

  const selectedRoute = known.find((route) => route.id === selectedId)
  const variants = selectedRoute ? lineVariants(known, selectedRoute.id) : []
  const stationList = selectedRoute ? (selectedRoute.stops ?? []).filter((stop) => stop.name) : []
  const stationIndex = selectedStop ? stationList.findIndex((stop) => stop.key === selectedStop.key) : -1
  // A station moves the map to it and opens its panel.
  const chooseStop = (stop: Stop) => {
    setSelectedStop(stop)
    setSelectedObjectKey(null)
    // The map frames the whole station: its stops, platforms and entrances.
    const bounds = selectedRoute ? stationExtent(selectedRoute, stop, stationDetails(variants, selectedRoute, stop)) : undefined
    setTarget({ lat: stop.lat, lon: stop.lon, zoom: 17, id: Date.now(), bounds })
  }
  // Every change of the selected line goes through here. Closing it (← Lines, or a click on the empty map)
  // returns the map to the view saved when the line was opened.
  // Opening a line fetches it again, so its tags are current even when the saved copy is old.
  useEffect(() => {
    if (selectedId !== null) refreshItemRef.current(selectedId)
  }, [selectedId, refreshItemRef])
  const selectLine = useCallback((value: SetStateAction<number | null>) => {
    const next = typeof value === 'function' ? value(selectedIdRef.current) : value
    // Another line clears the station of the last one.
    if (next !== selectedIdRef.current) {
      setSelectedStop(null)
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

  // The station named in the link is opened once its line has loaded.
  useEffect(() => {
    if (!selectedRoute || pendingStation.current === null) return
    const stop = (selectedRoute.stops ?? []).find((candidate) => candidate.key === pendingStation.current)
    pendingStation.current = null
    if (stop) {
      setSelectedStop(stop)
      if (pendingObject.current) setSelectedObjectKey(pendingObject.current)
    }
    pendingObject.current = null
  }, [selectedRoute])


  // Esc closes the selected object and leaves the station and line as they are.
  useEffect(() => {
    if (!selectedObjectKey) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setSelectedObjectKey(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [selectedObjectKey])

  // The line, station and object are kept in the hash. Opening a line or an object is a new history entry, so Back
  // returns to the list or the station. Closing an object is replaced, not pushed. Nothing is written when the hash already says so.
  useEffect(() => {
    const next: Selection = { line: selectedId, station: selectedStop?.key ?? null, object: selectedObjectKey }
    const current = parseSelection(window.location.hash)
    if (current.line === next.line && current.station === next.station && current.object === next.object) return
    const view = viewRef.current()
    if (!view) return
    const hash = formatHash(view, next)
    const opening = next.object !== null && next.object !== current.object
    if (current.line !== next.line || opening) window.history.pushState(null, '', hash)
    else window.history.replaceState(null, '', hash)
  }, [selectedId, selectedStop, selectedObjectKey, viewRef])

  // Back and forward move between lines and objects that were opened from the list.
  useEffect(() => {
    const onPopState = () => {
      const { line, object } = parseSelection(window.location.hash)
      if (line !== selectedIdRef.current) {
        if (line === null) setSelectedStop(null)
        selectLine(line)
      }
      setSelectedObjectKey(object ?? null)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [selectLine])

  // Picking a line opens its card and moves the map to the middle of the line.
  const chooseLine = (group: RouteSource[]) => {
    savedViewRef.current = viewToReturnTo(savedViewRef.current, viewRef.current())
    setSelectedStop(null)
    setSelectedObjectKey(null)
    setRouteOpen(false)
    selectLine(group[0].id)
    const centre = routeCentre(group[0])
    if (centre) setTarget({ ...centre, zoom: 13, id: Date.now() })
  }


  // A click on empty map: no object, no station, no line.
  const clearAll = useCallback(() => {
    setSelectedStop(null)
    setSelectedObjectKey(null)
    selectLine(null)
  }, [selectLine])

  const selectedObject: OsmRef | null = selectedObjectKey ? (parseRefKey(selectedObjectKey) ?? null) : null
  // A stop from a list: the map frames it and its object page opens. The station page is not used for it.
  const openStop = (stop: Stop) => {
    const bounds = selectedRoute ? stationExtent(selectedRoute, stop, stationDetails(variants, selectedRoute, stop)) : undefined
    setTarget({ lat: stop.lat, lon: stop.lon, zoom: 17, id: Date.now(), bounds })
    setSelectedStop(null)
    setSelectedObjectKey(stop.key)
  }
  return {
    selectedRoute,
    variants,
    stationList,
    stationIndex,
    selectedStop,
    setSelectedStop,
    selectedObject,
    selectedObjectKey,
    selectObject: setSelectedObjectKey,
    openStop,
    clearAll,
    selectLine,
    chooseLine,
    chooseStop,
    routeOpen,
    setRouteOpen,
  }
}
