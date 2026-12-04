// The selected line and station. Selecting a line also keeps the map view, the link and Back/Forward in step.
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { stationDetails, stationExtent } from '@/core/data/geojson'
import { type RouteSource, type Stop } from '@/core/data/route'
import { lineVariants, routeCentre } from '@/core/data/lines'
import { formatHash, parseSelection, type MapPosition, type Selection } from '@/core/map/position'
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
  // Whether the selected route's own page is open. Otherwise the line's page shows, with all its routes lit.
  const [routeOpen, setRouteOpen] = useState(false)
  // The id of the selected line, mirrored for the map's click handler. The view from when the line was opened.
  const selectedIdRef = useRef<number | null>(null)
  const savedViewRef = useRef<MapPosition | null>(null)
  // The station named in the link, kept until its line is loaded.
  const pendingStation = useRef<string | null>(parseSelection(window.location.hash).station)

  const selectedRoute = known.find((route) => route.id === selectedId)
  const variants = selectedRoute ? lineVariants(known, selectedRoute.id) : []
  const stationList = selectedRoute ? (selectedRoute.stops ?? []).filter((stop) => stop.name) : []
  const stationIndex = selectedStop ? stationList.findIndex((stop) => stop.key === selectedStop.key) : -1
  // A station moves the map to it and opens its panel.
  const chooseStop = (stop: Stop) => {
    setSelectedStop(stop)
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
    if (stop) setSelectedStop(stop)
  }, [selectedRoute])

  // The line and station are kept in the hash. A new line is a new history entry, so Back returns to the list.
  // Nothing is written when the hash already says so, which covers a link being opened and Back.
  useEffect(() => {
    const next: Selection = { line: selectedId, station: selectedStop?.key ?? null }
    const current = parseSelection(window.location.hash)
    if (current.line === next.line && current.station === next.station) return
    const view = viewRef.current()
    if (!view) return
    const hash = formatHash(view, next)
    if (current.line !== next.line) window.history.pushState(null, '', hash)
    else window.history.replaceState(null, '', hash)
  }, [selectedId, selectedStop, viewRef])

  // Back and forward move between lines that were opened from the list.
  useEffect(() => {
    const onPopState = () => {
      const { line } = parseSelection(window.location.hash)
      if (line === selectedIdRef.current) return
      if (line === null) setSelectedStop(null)
      selectLine(line)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [selectLine])

  // Picking a line opens its card and moves the map to the middle of the line.
  const chooseLine = (group: RouteSource[]) => {
    savedViewRef.current = viewToReturnTo(savedViewRef.current, viewRef.current())
    setSelectedStop(null)
    setRouteOpen(false)
    selectLine(group[0].id)
    const centre = routeCentre(group[0])
    if (centre) setTarget({ ...centre, zoom: 13, id: Date.now() })
  }


  return { selectedRoute, variants, stationList, stationIndex, selectedStop, setSelectedStop, selectLine, chooseLine, chooseStop, routeOpen, setRouteOpen }
}
