import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Button } from '@/ui/components/ui/button'
import 'maplibre-gl/dist/maplibre-gl.css'
import { config } from '@/core/config'
import { resolveColour } from '@/core/data/colour'
import { lineColourTag, linesToGeoJSON, platformAreasToGeoJSON, platformsToGeoJSON, RouteChangeTracker, sharedStationsToGeoJSON, routesToGeoJSON, unsharedRoutes, stopsToGeoJSON, type PointCollection, type RouteCollection, type OverviewCollection } from '@/core/data/geojson'
import { deriveRoute, recordElement, routeHolds, withPending, withReplaced, type RouteSource } from '@/core/data/route'
import { keyOf, type OsmElement, type RefKey } from '@/core/osm/model'
import { IndexedDbStore } from '@/core/data/idb-store'
import { groupLines, lineKey, routesInView } from '@/core/data/lines'
import { revalidateLogos } from '@/core/data/logos'
import { describeError, RouteLoader } from '@/core/data/route-loader'
import { LayeredStore, MemoryStore } from '@/core/data/store'
import { formatHash, parseHash, parseSelection, type MapPosition } from '@/core/map/position'
import { cameraPadding, NO_PADDING } from '@/core/map/padding'
import { pickClick, type ClickLayers } from '@/core/map/click'
import { EMPTY_HALO, type HaloCollection } from '@/core/map/halo'
import { addHalo, setHalo } from './selection-halo'
import { LOCATE_TIMEOUT_MS, LOCATE_ZOOM, locateErrorMessage } from '@/core/map/locate'
import { baseStyleUrl, hideBaseTransit } from './base-style'
import type { DraftView } from '@/ui/edits/useDrafts'
import { ensurePillImages } from './station-pill'
import { ensureDotImage } from './dot-image'
import { ensureArrowImage } from './arrow-image'
import { ensureEntranceIcons, logoIconName } from '@/ui/map-icons/entrance-images'
import { arrowRoutes, arrowsToGeoJSON, unselectedArrowRoutes } from '@/core/data/arrows'
import { casingColour, needsCasing } from '@/ui/colour'
import {
  emphasize,
  lineWidth,
  hoveredStationMatch,
  litLines,
  litStations,
  opacityFor,
  scaledPaint,
  stopImage,
  type Highlight,
  type NumberPaint,
} from './highlight'

// MapLibre 6 resolves its worker next to its own module, which a bundler does
// not emit. Pointing it at the bundled asset keeps the worker under the base path.
maplibregl.setWorkerUrl(workerUrl)

/** The zoomed-out lines, computed at the current zoom. */
function overviewLines(map: maplibregl.Map, routes: readonly RouteSource[]): OverviewCollection {
  return linesToGeoJSON(routes, map.getZoom())
}

/** Adds the dot image of each stop to the map, once per colour set, and returns the stops unchanged. */
function stopsWithImages(map: maplibregl.Map, collection: PointCollection): PointCollection {
  for (const stop of collection.features) ensureDotImage(map, stop.properties.colours as string[])
  return collection
}

/** A place the map should move to. A new id moves the map, even to the same place. */
export interface MapTarget {
  lat: number
  lon: number
  zoom: number
  id: number
  /** A view saved earlier, restored exactly, without the panel's padding. */
  restore?: boolean
  /** An area to fit, as [[west, south], [east, north]]. The map moves to show all of it, at most as close as BOUNDS_MAX_ZOOM. */
  bounds?: [[number, number], [number, number]]
}

const BOUNDS_MAX_ZOOM = 18
const ENTRANCE_SOURCE_ID = 'station-entrances'
const ENTRANCE_LAYER_ID = 'station-entrances-icon'
const ENTRANCE_LARGE_ZOOM = 18

/** The entrances with the operator's symbol as the large marker, when that image was added to the map. */
function withSymbol(map: maplibregl.Map, entrances: PointCollection | null | undefined, file: string | null | undefined): PointCollection {
  if (!entrances) return { type: 'FeatureCollection', features: [] }
  if (!file) return entrances
  return {
    ...entrances,
    features: entrances.features.map((feature) => {
      const name = logoIconName(String(feature.properties.icon).replace('entrance-', ''), file)
      return map.hasImage(name) ? { ...feature, properties: { ...feature.properties, iconLarge: name } } : feature
    }),
  }
}

const SOURCE_ID = 'transit-routes'
const CASING_LAYER_ID = 'routes-casing'
// The casings: only the parts of a line that no other line shares, so shared ways carry no outline.
const CASING_SOURCE_ID = 'transit-routes-casing'
const OVERVIEW_CASING_LAYER_ID = 'transit-overview-casing'
const LAYER_ID = 'transit-routes-line'
const ARROW_SOURCE_ID = 'transit-route-arrows-source'
const ARROW_LAYER_ID = 'transit-route-arrows'
// Distance between the direction arrows along a line, in CSS pixels.
const ARROW_SPACING = 36
// Copies of the lit lines, drawn over the dimmed ones, so a hovered or selected line is on top of them.
const LIT_CASING_LAYER_ID = 'routes-casing-lit'
const LIT_LAYER_ID = 'transit-routes-line-lit'
const LIT_OVERVIEW_CASING_LAYER_ID = 'transit-overview-casing-lit'
const LIT_OVERVIEW_LAYER_ID = 'transit-overview-line-lit'
// Zoomed out, one line per route name, drawn from the visible zoom up to the zoom where routes take over.
const OVERVIEW_SOURCE_ID = 'transit-overview'
const OVERVIEW_LAYER_ID = 'transit-overview-line'
const STOP_SOURCE_ID = 'transit-stops'
const STOP_LAYER_ID = 'transit-stops-circle'
const STOP_ALL_LAYER_ID = 'transit-stops-all-circle'
const STOP_LABEL_ID = 'transit-stops-name'
// Platform outlines, drawn as dashed lines beside the track from the zoom where stops are drawn.
const PLATFORM_SOURCE_ID = 'transit-platforms'
const PLATFORM_LAYER_ID = 'transit-platforms-line'
// Platforms mapped as closed ways are areas: a subtle fill with a thin outline.
const PLATFORM_AREA_SOURCE_ID = 'transit-platform-areas'
const PLATFORM_AREA_FILL_LAYER_ID = 'transit-platform-areas-fill'
const PLATFORM_AREA_LINE_LAYER_ID = 'transit-platform-areas-line'
// Stations served by two lines are drawn as a pill over their dot, with the colour of each line.
const PILL_SOURCE_ID = 'transit-shared-stations'
const PILL_LAYER_ID = 'transit-shared-stations-pill'
// The layers a click can pick, by kind. A click on one of them selects it; see pickClick for the priority.
const CLICK_LAYERS: ClickLayers = {
  entrance: [ENTRANCE_LAYER_ID],
  platform: [PLATFORM_LAYER_ID, PLATFORM_AREA_FILL_LAYER_ID, PLATFORM_AREA_LINE_LAYER_ID],
  stop: [STOP_ALL_LAYER_ID, STOP_LABEL_ID],
  station: [STOP_LAYER_ID],
  pill: [PILL_LAYER_ID],
  line: [LAYER_ID, OVERVIEW_LAYER_ID],
}
// Layers a pointer can hover: the lines, the stations and the objects of a station. Names are clickable, not hovered.
const HOVER_LAYERS = [...CLICK_LAYERS.line, ...CLICK_LAYERS.entrance, ...CLICK_LAYERS.platform, STOP_ALL_LAYER_ID, ...CLICK_LAYERS.station, ...CLICK_LAYERS.pill]
// Badges are too crowded to read below this zoom.
// Stations are drawn, and named, from this zoom on.
const STOP_MIN_ZOOM = 14
// The radius of a station dot, growing from the lowest visible zoom to STOP_MIN_ZOOM.
const STOP_RADIUS_ZOOMED: NumberPaint = ['interpolate', ['linear'], ['zoom'], config.lineVisibleZoom, 2, STOP_MIN_ZOOM, 4]
// Wait for the map to settle before querying, so a fast pan or zoom sends one request.
const MOVE_DEBOUNCE_MS = 400
// The locate button sits in the navigation control's corner, under the zoom and compass buttons.
class LocateControl implements maplibregl.IControl {
  private container: HTMLDivElement | null = null
  private button: HTMLButtonElement | null = null

  private readonly onLocate: () => void
  private readonly isLocating: () => boolean

  constructor(onLocate: () => void, isLocating: () => boolean) {
    this.onLocate = onLocate
    this.isLocating = isLocating
  }

  onAdd(): HTMLElement {
    this.container = document.createElement('div')
    this.container.className = 'maplibregl-ctrl maplibregl-ctrl-group'
    this.button = document.createElement('button')
    this.button.type = 'button'
    this.button.title = 'Show my location'
    this.button.setAttribute('aria-label', 'Show my location')
    this.button.className = 'locate-button'
    this.button.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>' +
      '<path d="M12 1v3M12 20v3M1 12h3M20 12h3"/></svg>'
    this.button.addEventListener('click', () => {
      if (!this.isLocating()) this.onLocate()
    })
    this.container.appendChild(this.button)
    return this.container
  }

  onRemove(): void {
    this.container?.remove()
    this.container = null
    this.button = null
  }

  setBusy(busy: boolean): void {
    if (this.button) this.button.disabled = busy
  }
}

const emptyRoutes: RouteCollection = { type: 'FeatureCollection', features: [] }

interface Coloured {
  features: { properties: { colour: string } }[]
}

/** Adds each line's casing to every feature: only light lines get one, a darker shade of their own colour. */
function withCasing<C extends Coloured>(collection: C): C {
  return {
    ...collection,
    features: collection.features.map((feature) => ({
      ...feature,
      properties: {
        ...feature.properties,
        hasCasing: needsCasing(feature.properties.colour),
        casing: casingColour(feature.properties.colour),
      },
    })),
  } as C
}
const emptyPoints: PointCollection = { type: 'FeatureCollection', features: [] }

interface MapViewProps {
  target?: MapTarget
  /** The entrances of the selected station, drawn as icons on the map. Null when no station is selected. */
  entrances?: PointCollection | null
  /** The Commons file of the operator's symbol, shown on the entrance markers instead of the mode icon. */
  entranceSymbol?: string | null
  setKnown: Dispatch<SetStateAction<RouteSource[]>>
  /** A click on an OSM object (a RefKey) selects it. */
  onSelectObject: (key: RefKey) => void
  /** Moves the map, the same way a station chosen in the panel does. Used to zoom in on a station that is not an object. */
  onZoomTo: (target: MapTarget) => void
  /** A click on empty map clears the object and the line. */
  onClear: () => void
  /** The ring or outline around the selected object. */
  halo?: HaloCollection
  setSelectedId: Dispatch<SetStateAction<number | null>>
  /** The line key of the selected line, or null. The other lines and stations are faded. */
  selectedKey: string | null
  /** The id of the selected route, or null. Its direction gets arrows along the line. */
  selectedRouteId: number | null
  /** The route whose page is open, or null. Then only that route gets arrows and is lit. */
  focusRouteId: number | null
  /** The line key under the pointer in the list, or null. Lit like a line hovered on the map. */
  hoveredKey: string | null
  /** Set when the pointer moves onto or off a line on the map. */
  setHoveredLine: Dispatch<SetStateAction<string | null>>
  /** The routes with a point in the visible area, for the list of lines on screen. */
  setVisible: Dispatch<SetStateAction<RouteSource[]>>
  /** Set by the map to reload the visible area. The panel calls it from its own button. */
  reloadRef: { current: () => void }
  /** Set by the map: shows the routes that hold an object again, with its pending edits. */
  redrawRef: { current: (key: RefKey) => void }
  /** Set by the map: records the objects an upload saved, on the map and in the saved copies. */
  savedRef: { current: (elements: OsmElement[]) => Promise<void> }
  /** Set by the map: fetches one route from the OSM API again, so its tags are current. Pending edits stay on top. */
  refreshItemRef: { current: (id: number) => void }
  /** Set by the map to fetch the selected line again from the OSM API, with its route_master and routes. */
  reloadLineRef: { current: (id: number) => Promise<void> }
  /** The pending edits: their tags replace the loaded ones, and edits the server outdated are dropped. */
  draftRef: { current: DraftView }
  /** Set by the map to read its current view, the one to return to when a line is closed. */
  viewRef: { current: () => MapPosition | null }
  /** The transport modes (route tag values) the user has switched off. */
  hiddenModes: ReadonlySet<string>
  /** Reports the modes on the map, so the screen can offer them as chips. */
  setModesOnMap: Dispatch<SetStateAction<string[]>>
  /** Set while lines are being loaded. The lines panel shows it on its reload button. */
  setLoading: Dispatch<SetStateAction<boolean>>
}

export function MapView({
  target,
  entrances,
  entranceSymbol,
  setKnown,
  onSelectObject,
  onZoomTo,
  onClear,
  halo,
  setSelectedId,
  selectedKey,
  selectedRouteId,
  focusRouteId,
  hoveredKey,
  setHoveredLine,
  setVisible,
  reloadRef,
  redrawRef,
  savedRef,
  refreshItemRef,
  reloadLineRef,
  draftRef,
  viewRef,
  hiddenModes,
  setModesOnMap,
  setLoading,
}: MapViewProps) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  // The selection and the restyling of the layers for it, which the map effect sets up once the map exists.
  const selectedKeyRef = useRef<string | null>(selectedKey)
  const selectedRouteIdRef = useRef<number | null>(selectedRouteId)
  const focusRouteIdRef = useRef<number | null>(focusRouteId)
  const hoveredKeyRef = useRef<string | null>(hoveredKey)
  const applyHighlight = useRef<() => void>(() => {})
  const retry = useRef<() => void>(() => {})
  // Seconds until the OSM API is asked again after a rate limit, or null when no cooldown is running.
  const [waitSeconds, setWaitSeconds] = useState<number | null>(null)
  const [zoomedOut, setZoomedOut] = useState(false)
  // What went wrong with the last load, or null when everything in view loaded.
  const [loadError, setLoadError] = useState<string | null>(null)
  // What went wrong with the last locate request, or null.
  const [locateError, setLocateError] = useState<string | null>(null)
  const hiddenModesRef = useRef<ReadonlySet<string>>(hiddenModes)
  const onSelectObjectRef = useRef(onSelectObject)
  const onClearRef = useRef(onClear)
  const onZoomRef = useRef(onZoomTo)
  const haloRef = useRef<HaloCollection>(halo ?? EMPTY_HALO)
  const redraw = useRef<() => void>(() => {})

  useEffect(() => {
    selectedKeyRef.current = selectedKey
    selectedRouteIdRef.current = selectedRouteId
    focusRouteIdRef.current = focusRouteId
    hoveredKeyRef.current = hoveredKey
    applyHighlight.current()
  }, [selectedKey, selectedRouteId, focusRouteId, hoveredKey])

  useEffect(() => {
    onSelectObjectRef.current = onSelectObject
    onClearRef.current = onClear
    onZoomRef.current = onZoomTo
  }, [onSelectObject, onClear, onZoomTo])

  // The halo follows the selected object. Its source is added once, with the other layers.
  useEffect(() => {
    haloRef.current = halo ?? EMPTY_HALO
    const map = mapRef.current
    if (map?.getSource('selection-halo')) setHalo(map, haloRef.current)
  }, [halo])

  useEffect(() => {
    hiddenModesRef.current = hiddenModes
    redraw.current()
  }, [hiddenModes])

  useEffect(() => {
    if (!container.current) return
    const start = parseHash(window.location.hash) ?? config.initialView
    const map = new maplibregl.Map({
      container: container.current,
      style: baseStyleUrl,
      center: [start.lon, start.lat],
      zoom: start.zoom,
    })
    mapRef.current = map

    // Each new view cancels the request still in flight, so only the latest view can update the map.
    let controller: AbortController | undefined
    const drawn = new RouteChangeTracker()
    // The routes as shown, with pending edits, and the server's copies they come from.
    const seen = new Map<number, RouteSource>()
    const server = new Map<number, RouteSource>()
    const withDrafts = (route: RouteSource) => withPending(route, draftRef.current.keys(), draftRef.current.element)
    // A route loaded from the server shows its pending edits. Edits of objects the server changed since are dropped.
    const adopt = (route: RouteSource): RouteSource => {
      server.set(route.id, route)
      const view = draftRef.current
      if (route.raw) {
        for (const key of view.keys()) {
          const element = recordElement(route.raw, key)
          if (element) view.serverChanged(element)
        }
      }
      return withDrafts(route)
    }
    // The routes last drawn, so the stations can move with their lanes when the zoom changes.
    let shownRoutes: RouteSource[] = []
    // The routes whose mode is not switched off. Only these are drawn and listed.
    const shownMode = (route: RouteSource) => !hiddenModesRef.current.has(route.tags.route ?? '')
    // The routes on screen, from the routes loaded so far.
    const publishVisible = () => {
      const bounds = map.getBounds()
      setVisible(
        routesInView([...seen.values()].filter(shownMode), { south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast() }),
      )
    }
    const loader = new RouteLoader(config.osmApiUrl, {
      overpassUrls: config.overpassUrls,
      store: new LayeredStore(new MemoryStore(300), new IndexedDbStore()),
      onCooldown: (until) => setWaitSeconds(Math.ceil((until - Date.now()) / 1000)),
    })
    const lookups = () => ({
      source: map.getSource<maplibregl.GeoJSONSource>(SOURCE_ID),
      stops: map.getSource<maplibregl.GeoJSONSource>(STOP_SOURCE_ID),
      platforms: map.getSource<maplibregl.GeoJSONSource>(PLATFORM_SOURCE_ID),
      platformAreas: map.getSource<maplibregl.GeoJSONSource>(PLATFORM_AREA_SOURCE_ID),
      pills: map.getSource<maplibregl.GeoJSONSource>(PILL_SOURCE_ID),
      overview: map.getSource<maplibregl.GeoJSONSource>(OVERVIEW_SOURCE_ID),
    })
    // The direction arrows follow the selected route. They are set again only when it or the shown routes change.
    let arrowsShown: { routes: RouteSource[]; selectedId: number | null; key: string | null; focus: number | null } | null = null
    const updateArrows = () => {
      const source = map.getSource<maplibregl.GeoJSONSource>(ARROW_SOURCE_ID)
      const selectedId = selectedRouteIdRef.current
      const key = selectedKeyRef.current
      const focus = focusRouteIdRef.current
      if (!source) return
      if (arrowsShown?.routes === shownRoutes && arrowsShown.selectedId === selectedId && arrowsShown.key === key && arrowsShown.focus === focus) return
      arrowsShown = { routes: shownRoutes, selectedId, key, focus }
      // With a line selected, its direction gets arrows. Without one, every line shows arrows where its routes split.
      const routes =
        key === null
          ? groupLines(shownRoutes).flatMap(unselectedArrowRoutes)
          : arrowRoutes(shownRoutes.filter((route) => lineKey(route) === key), selectedId, focus !== null)
      const collection = arrowsToGeoJSON(routes)
      source.setData({
        type: 'FeatureCollection',
        features: collection.features.map((feature) => ({
          ...feature,
          properties: { image: ensureArrowImage(map, feature.properties.colour) },
        })),
      })
    }
    // Lines and stations come from the same routes, so they are set together.
    const show = (all: RouteSource[], next: RouteCollection) => {
      const { source, stops, platforms, platformAreas, pills, overview } = lookups()
      if (!source) return
      const routes = all.filter(shownMode)
      setModesOnMap([...new Set([...seen.values()].map((route) => route.tags.route ?? ''))].filter(Boolean))
      source.setData(withCasing(next))
      map.getSource<maplibregl.GeoJSONSource>(CASING_SOURCE_ID)?.setData(withCasing(routesToGeoJSON(unsharedRoutes(routes))))
      overview?.setData(withCasing(overviewLines(map, routes)))
      shownRoutes = routes
      updateArrows()
      stops?.setData(stopsWithImages(map, stopsToGeoJSON(routes)))
      platforms?.setData(platformsToGeoJSON(routes))
      platformAreas?.setData(platformAreasToGeoJSON(routes))
      const shared = sharedStationsToGeoJSON(routes, map.getZoom())
      ensurePillImages(map, shared.features)
      pills?.setData(shared)
      publishVisible()
    }

    let debounce: ReturnType<typeof setTimeout> | undefined
    const loadLines = async (refresh = false) => {
      controller?.abort()
      // Between overpassLineZoom and minLineZoom, lines come from the Overpass mirrors in one query per view.
      const viaMirrors =
        map.getZoom() < config.minLineZoom && map.getZoom() >= config.overpassLineZoom && config.overpassUrls.length > 0
      if (map.getZoom() < config.minLineZoom && !viaMirrors) {
        // Zoomed out, nothing is requested. Lines loaded so far stay on the map.
        const current = new AbortController()
        controller = current
        if (map.getZoom() >= config.lineVisibleZoom) {
          // Routes saved by earlier visits show from the visible zoom on, without a request.
          const bounds = map.getBounds()
          const saved = await loader
            .cached({ south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast() }, current.signal)
            .catch(() => null)
          if (current.signal.aborted) return
          let added = false
          for (const route of saved ?? []) {
            if (seen.has(route.id)) continue
            seen.set(route.id, adopt(route))
            added = true
          }
          if (added) setKnown([...seen.values()])
        }
        const routes = [...seen.values()]
        const next = drawn.next(routes.filter(shownMode))
        if (next) show(routes, next)
        setZoomedOut(map.getZoom() < config.lineVisibleZoom)
        setLoading(false)
        setLoadError(null)
        return
      }
      setZoomedOut(false)
      const left = loader.cooldownLeft()
      setWaitSeconds(left > 0 ? Math.ceil(left / 1000) : null)
      const current = new AbortController()
      controller = current
      const bounds = map.getBounds()
      setLoading(true)
      try {
        // Routes are drawn as parts of the view arrive, and again when all of it has.
        // Only a change in the set of routes reaches the map, so the lines do not flicker on every response.
        const draw = (routes: RouteSource[]) => {
          for (const route of routes) seen.set(route.id, adopt(route))
          setKnown([...seen.values()])
          const next = drawn.next(routes.filter(shownMode))
          if (next) show(routes, next)
        }
        const result = await loader.load(
          { south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast() },
          current.signal,
          (partial) => draw(partial.routes),
          { refresh, overpassFirst: viaMirrors },
        )
        // Routes that did load stay drawn even when some requests failed.
        draw(result.routes)
        if (result.failures.length > 0) {
          console.error('Some rail route requests failed:', result.failures)
          const first = result.failures[0]
          setLoadError(
            `${result.failures.length} of the requests for this view failed (${first.reason}, ${first.kind} ${first.url}). Routes that loaded are shown.`,
          )
        } else {
          setLoadError(null)
        }
        setLoading(false)
        setWaitSeconds(null)
      } catch (error) {
        if (current.signal.aborted) return
        console.error('Could not load rail routes:', error)
        setLoading(false)
        setLoadError(`Could not load lines: ${describeError(error)}.`)
      }
    }
    redraw.current = () => {
      const routes = [...seen.values()]
      const next = drawn.next(routes.filter(shownMode))
      if (next) show(routes, next)
    }
    retry.current = () => void loadLines()
    reloadRef.current = () => {
      revalidateLogos()
      void loadLines(true)
    }
    refreshItemRef.current = (id) => {
      // Only routes on the map are refreshed. A route_master is not a route, and its tags come with its routes.
      if (!seen.has(id)) return
      loader
        .fresh(id, new AbortController().signal)
        .then((route) => {
          if (!seen.has(id)) return
          seen.set(id, adopt(route))
          setKnown([...seen.values()])
          redraw.current()
        })
        .catch((error: unknown) => console.error(`Could not refresh line ${id}:`, error))
    }
    reloadLineRef.current = async (id) => {
      const selected = seen.get(id)
      if (!selected) return
      const key = lineKey(selected)
      const ids = [...seen.values()].filter((route) => lineKey(route) === key).map((route) => route.id)
      const { routes, gone } = await loader.reloadLine(ids, selected.master?.id, new AbortController().signal)
      for (const id of gone) {
        seen.delete(id)
        server.delete(id)
      }
      for (const route of routes) seen.set(route.id, adopt(route))
      setKnown([...seen.values()])
      redraw.current()
    }
    const redrawSeen = () => {
      setKnown([...seen.values()])
      const routes = [...seen.values()]
      const next = drawn.next(routes.filter(shownMode))
      if (next) show(routes, next)
    }
    redrawRef.current = (key) => {
      const touched = [...server.values()].filter((route) => routeHolds(route, key))
      for (const route of touched) seen.set(route.id, withDrafts(route))
      if (touched.length > 0) redrawSeen()
    }
    savedRef.current = (elements) => {
      const replacements = new Map(elements.map((element) => [keyOf(element), element]))
      const ids: number[] = []
      for (const route of server.values()) {
        if (!route.raw) continue
        const record = withReplaced(route.raw, replacements)
        if (record === route.raw) continue
        ids.push(route.id)
        const updated = deriveRoute(record)
        server.set(route.id, updated)
        seen.set(route.id, withDrafts(updated))
      }
      if (ids.length > 0) redrawSeen()
      return loader.saveElements(elements, ids)
    }
    viewRef.current = () => {
      const centre = map.getCenter()
      return { lat: centre.lat, lon: centre.lng, zoom: map.getZoom() }
    }

    // Keep the position in the hash so a reload or a shared link opens the same place.
    // replaceState does not fire hashchange, so this does not loop.
    // The selection in the hash is kept as it is; the line and station are written by StartScreen.
    const writeHash = () => {
      const center = map.getCenter()
      const hash = formatHash({ lat: center.lat, lon: center.lng, zoom: map.getZoom() }, parseSelection(window.location.hash))
      window.history.replaceState(null, '', hash)
    }

    // A line named in the link is loaded by its id and selected, whether or not its view is loaded.
    // A line that cannot be loaded is dropped from the link, and the list shows instead.
    const lineRequest = new AbortController()
    const requestedLine = parseSelection(window.location.hash).line
    if (requestedLine !== null) {
      loader
        .route(requestedLine, lineRequest.signal)
        .then((route) => {
          seen.set(route.id, adopt(route))
          setKnown([...seen.values()])
          setSelectedId(route.id)
        })
        .catch((error: unknown) => {
          if (lineRequest.signal.aborted) return
          console.error('Could not load the line in the link:', error)
          const center = map.getCenter()
          window.history.replaceState(null, '', formatHash({ lat: center.lat, lon: center.lng, zoom: map.getZoom() }))
        })
    }

    // Hover is kept here and read by applyHighlight, which restyles the layers. Nothing is redrawn.
    // The line last reported to the parent, and the station under the pointer with the lines serving it.
    let reportedLine: string | null = null
    let hoverName: string | null = null
    let hoverStationLines: string[] = []
    applyHighlight.current = () => {
      // The layers exist once the style has loaded; until then there is nothing to restyle.
      if (!map.getLayer(STOP_LABEL_ID)) return
      updateArrows()
      const highlight: Highlight = {
        selectedKey: selectedKeyRef.current,
        focusRouteId: focusRouteIdRef.current,
        hoverLines: [...new Set([...(hoveredKeyRef.current ? [hoveredKeyRef.current] : []), ...hoverStationLines])],
        hoverName,
      }
      const selectedKey = highlight.selectedKey
      const lineOpacity = opacityFor(highlight, litLines(highlight), selectedKey === null ? null : ['==', ['get', 'lineKey'], selectedKey])
      const stationOpacity = opacityFor(highlight, litStations(highlight), selectedKey === null ? null : ['in', selectedKey, ['get', 'lines']])
      const stationMatch = hoveredStationMatch(highlight)
      map.setPaintProperty(OVERVIEW_LAYER_ID, 'line-opacity', lineOpacity)
      map.setPaintProperty(OVERVIEW_LAYER_ID, 'line-width', 3)
      map.setPaintProperty(OVERVIEW_CASING_LAYER_ID, 'line-opacity', lineOpacity)
      map.setPaintProperty(OVERVIEW_CASING_LAYER_ID, 'line-width', 4)
      map.setPaintProperty(CASING_LAYER_ID, 'line-opacity', lineOpacity)
      map.setPaintProperty(CASING_LAYER_ID, 'line-width', lineWidth(4, 2))
      map.setPaintProperty(LAYER_ID, 'line-opacity', lineOpacity)
      map.setPaintProperty(LAYER_ID, 'line-width', lineWidth(4))
      // The lit lines are drawn again on top, at full opacity. Nothing is lit: the filter matches no line.
      const lit = litLines(highlight)
      const litFilter: maplibregl.FilterSpecification = lit.length > 0 ? (['any', ...lit] as maplibregl.FilterSpecification) : ['literal', false]
      const litCasingFilter = ['all', ['get', 'hasCasing'], litFilter] as unknown as maplibregl.FilterSpecification
      map.setFilter(LIT_OVERVIEW_CASING_LAYER_ID, litCasingFilter)
      map.setFilter(LIT_OVERVIEW_LAYER_ID, litFilter)
      map.setFilter(LIT_CASING_LAYER_ID, litCasingFilter)
      map.setFilter(LIT_LAYER_ID, litFilter)
      map.setPaintProperty(PILL_LAYER_ID, 'icon-opacity', stationOpacity)
      map.setPaintProperty(PLATFORM_LAYER_ID, 'line-opacity', stationOpacity)
      map.setPaintProperty(PLATFORM_AREA_FILL_LAYER_ID, 'fill-opacity', scaledPaint(0.18, stationOpacity))
      map.setPaintProperty(PLATFORM_AREA_LINE_LAYER_ID, 'line-opacity', stationOpacity)
      map.setPaintProperty(STOP_LAYER_ID, 'circle-opacity', stationOpacity)
      map.setPaintProperty(STOP_LAYER_ID, 'circle-stroke-opacity', stationOpacity)
      map.setPaintProperty(STOP_LAYER_ID, 'circle-radius', emphasize(STOP_RADIUS_ZOOMED, 2, stationMatch))
      map.setPaintProperty(STOP_ALL_LAYER_ID, 'icon-opacity', stationOpacity)
      map.setLayoutProperty(STOP_ALL_LAYER_ID, 'icon-size', emphasize(1, 0.5, stationMatch))
      // Stops the selected line serves are drawn in its colour, not in the colour of the line on top.
      const selectedGroup = shownRoutes.filter((route) => highlight.selectedKey !== null && lineKey(route) === highlight.selectedKey)
      const selectedImage =
        selectedGroup.length > 0 ? ensureDotImage(map, [resolveColour(lineColourTag(selectedGroup)).colour]) : null
      map.setLayoutProperty(STOP_ALL_LAYER_ID, 'icon-image', stopImage(highlight.selectedKey, selectedImage) as unknown as maplibregl.ExpressionSpecification)
      map.setPaintProperty(STOP_LABEL_ID, 'text-opacity', stationOpacity)
    }

    // The zoomed-out lines and the capsules depend on the zoom, so they are computed again at each zoom.
    // Stops and platforms do not depend on it, so they are only computed when the routes change.
    // The lanes of the zoomed-out lines are in screen pixels, so they are computed again every quarter of a zoom
    // level; the capsules only when the whole level changes, and between two steps the drawing stays as it is.
    let lineStep = Math.floor(map.getZoom() * 4)
    let zoomStep = Math.floor(map.getZoom())
    map.on('zoomend', () => {
      const quarter = Math.floor(map.getZoom() * 4)
      if (quarter !== lineStep) {
        lineStep = quarter
        if (shownRoutes.length > 0) map.getSource<maplibregl.GeoJSONSource>(OVERVIEW_SOURCE_ID)?.setData(withCasing(overviewLines(map, shownRoutes)))
      }
      const step = Math.floor(map.getZoom())
      if (step === zoomStep) return
      zoomStep = step
      const shared = sharedStationsToGeoJSON(shownRoutes, map.getZoom())
      ensurePillImages(map, shared.features)
      map.getSource<maplibregl.GeoJSONSource>(PILL_SOURCE_ID)?.setData(shared)
    })
    map.on('load', () => {
      hideBaseTransit(map)
      map.addSource(SOURCE_ID, { type: 'geojson', data: emptyRoutes })
      map.addSource(CASING_SOURCE_ID, { type: 'geojson', data: emptyRoutes })
      map.addSource(OVERVIEW_SOURCE_ID, { type: 'geojson', data: emptyRoutes })
      // Zoomed out, the casing is drawn under the thin overview lines too, so pale ones stay visible.
      map.addLayer({
        id: OVERVIEW_CASING_LAYER_ID,
        type: 'line',
        source: OVERVIEW_SOURCE_ID,
        minzoom: config.lineVisibleZoom,
        maxzoom: config.minLineZoom,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        filter: ['get', 'hasCasing'],
        paint: { 'line-color': ['get', 'casing'], 'line-width': 4, 'line-offset': ['get', 'offset'] },
      })
      map.addLayer({
        id: OVERVIEW_LAYER_ID,
        type: 'line',
        source: OVERVIEW_SOURCE_ID,
        minzoom: config.lineVisibleZoom,
        maxzoom: config.minLineZoom,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'colour'], 'line-width': 3, 'line-offset': ['get', 'offset'] },
      })
      map.addSource(STOP_SOURCE_ID, { type: 'geojson', data: emptyPoints })
      map.addSource(ARROW_SOURCE_ID, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addSource(PLATFORM_SOURCE_ID, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addSource(PLATFORM_AREA_SOURCE_ID, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addSource(PILL_SOURCE_ID, { type: 'geojson', data: emptyPoints })
      // A casing under each light route, a darker shade of the line, keeps it readable over the basemap.
      map.addLayer({
        id: CASING_LAYER_ID,
        type: 'line',
        source: CASING_SOURCE_ID,
        minzoom: config.minLineZoom,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        filter: ['get', 'hasCasing'],
        paint: { 'line-color': ['get', 'casing'], 'line-width': 6 },
      })
      map.addLayer({
        id: LAYER_ID,
        type: 'line',
        source: SOURCE_ID,
        minzoom: config.minLineZoom,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'colour'], 'line-width': 4 },
      })
      // Lit lines on top: the same lines again, filtered to the selected and hovered ones, at full opacity.
      const noneLit: maplibregl.FilterSpecification = ['literal', false]
      map.addLayer({ id: LIT_OVERVIEW_CASING_LAYER_ID, type: 'line', source: OVERVIEW_SOURCE_ID, minzoom: config.lineVisibleZoom, maxzoom: config.minLineZoom, layout: { 'line-cap': 'round', 'line-join': 'round' }, filter: noneLit, paint: { 'line-color': ['get', 'casing'], 'line-width': 4, 'line-offset': ['get', 'offset'] } })
      map.addLayer({ id: LIT_OVERVIEW_LAYER_ID, type: 'line', source: OVERVIEW_SOURCE_ID, minzoom: config.lineVisibleZoom, maxzoom: config.minLineZoom, layout: { 'line-cap': 'round', 'line-join': 'round' }, filter: noneLit, paint: { 'line-color': ['get', 'colour'], 'line-width': 3, 'line-offset': ['get', 'offset'] } })
      map.addLayer({ id: LIT_CASING_LAYER_ID, type: 'line', source: CASING_SOURCE_ID, minzoom: config.minLineZoom, layout: { 'line-cap': 'round', 'line-join': 'round' }, filter: noneLit, paint: { 'line-color': ['get', 'casing'], 'line-width': 6 } })
      map.addLayer({ id: LIT_LAYER_ID, type: 'line', source: SOURCE_ID, minzoom: config.minLineZoom, layout: { 'line-cap': 'round', 'line-join': 'round' }, filter: noneLit, paint: { 'line-color': ['get', 'colour'], 'line-width': 4 } })
      // Direction arrows of the selected route, drawn along its line on top of the lines.
      map.addLayer({
        id: ARROW_LAYER_ID,
        type: 'symbol',
        source: ARROW_SOURCE_ID,
        minzoom: config.minLineZoom,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': ARROW_SPACING,
          'icon-image': ['get', 'image'],
          'icon-size': 0.5,
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })
      // Platforms sit under the lines and stations, from STOP_MIN_ZOOM on: areas as a fill with an
      // outline, and platforms mapped as open ways as a dashed line beside the track.
      map.addLayer({
        id: PLATFORM_AREA_FILL_LAYER_ID,
        type: 'fill',
        source: PLATFORM_AREA_SOURCE_ID,
        minzoom: STOP_MIN_ZOOM,
        paint: { 'fill-color': ['get', 'colour'], 'fill-opacity': 0.18 },
      }, CASING_LAYER_ID)
      map.addLayer({
        id: PLATFORM_AREA_LINE_LAYER_ID,
        type: 'line',
        source: PLATFORM_AREA_SOURCE_ID,
        minzoom: STOP_MIN_ZOOM,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'colour'], 'line-width': 1.5, 'line-opacity': 0.8 },
      }, CASING_LAYER_ID)
      map.addLayer({
        id: PLATFORM_LAYER_ID,
        type: 'line',
        source: PLATFORM_SOURCE_ID,
        minzoom: STOP_MIN_ZOOM,
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'colour'], 'line-width': 5, 'line-dasharray': [2, 1.5] },
      }, CASING_LAYER_ID)
      // Stations sit under the lines. Zoomed out, one dot per station served by one line; a station served by
      // two or more lines is drawn as a capsule instead, so it never shows both, and capsules that overlap
      // leave the one with more lines. From STOP_MIN_ZOOM on, one dot per stop, so a station served by parallel
      // tracks shows a dot on each.
      map.addLayer({
        id: STOP_LAYER_ID,
        type: 'circle',
        source: STOP_SOURCE_ID,
        minzoom: config.lineVisibleZoom,
        maxzoom: STOP_MIN_ZOOM,
        filter: ['all', ['==', ['get', 'primary'], 'true'], ['!=', ['get', 'pill'], 'true']],
        paint: {
          'circle-radius': STOP_RADIUS_ZOOMED,
          'circle-color': '#ffffff',
          'circle-stroke-color': ['get', 'colour'],
          'circle-stroke-width': 2,
        },
      })
      map.addLayer({
        id: PILL_LAYER_ID,
        type: 'symbol',
        source: PILL_SOURCE_ID,
        minzoom: config.lineVisibleZoom,
        maxzoom: STOP_MIN_ZOOM,
        layout: {
          'icon-image': ['get', 'image'],
          // The shape lies across the track, at the angle of the track at the station.
          'icon-rotate': ['get', 'angle'],
          'icon-rotation-alignment': 'map',
          // Capsules that would overlap are not both drawn: the station with more lines is kept and the other
          // is left out, so a crowded view shows fewer stations and a sparse one shows them all.
          'icon-allow-overlap': false,
          'icon-padding': 2,
          'symbol-sort-key': ['-', 0, ['length', ['get', 'lines']]],
        },
      })
      // One dot per stop from STOP_MIN_ZOOM on, in the colour of the top line serving the station.
      map.addLayer({
        id: STOP_ALL_LAYER_ID,
        type: 'symbol',
        source: STOP_SOURCE_ID,
        minzoom: STOP_MIN_ZOOM,
        layout: { 'icon-image': ['get', 'image'], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      })
      // Names are set on the first stop of each name only, so a station is named once.
      map.addLayer({
        id: STOP_LABEL_ID,
        type: 'symbol',
        source: STOP_SOURCE_ID,
        minzoom: STOP_MIN_ZOOM,
        layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 0.9], 'text-anchor': 'top' },
        paint: { 'text-color': '#1b2430', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
      })
      // The selection halo sits under the names and above the lines and stops.
      addHalo(map, STOP_LABEL_ID, haloRef.current)
      // One click handler: the features under the pointer are queried once and pickClick chooses what the click does.
      map.on('click', (event) => {
        const layers = [...HOVER_LAYERS, STOP_LABEL_ID].filter((id) => map.getLayer(id))
        const hits = map.queryRenderedFeatures(event.point, { layers }).map((feature) => ({
          layer: feature.layer.id,
          properties: feature.properties ?? {},
          at: feature.geometry.type === 'Point' ? (feature.geometry.coordinates as [number, number]) : ([event.lngLat.lng, event.lngLat.lat] as [number, number]),
        }))
        const action = pickClick(hits, CLICK_LAYERS)
        if (action.type === 'object') onSelectObjectRef.current(action.key)
        else if (action.type === 'zoom') onZoomRef.current({ lat: action.at[1], lon: action.at[0], zoom: Math.max(map.getZoom() + 2, STOP_MIN_ZOOM), id: Date.now() })
        else if (action.type === 'line') {
          // Clicking a line selects it, and clicking the selected line again clears the selection.
          setSelectedId((current) => {
            const selectedRoute = current === null ? undefined : seen.get(current)
            const route = seen.get(action.id)
            return selectedRoute && route && lineKey(selectedRoute) === lineKey(route) ? null : action.id
          })
        } else onClearRef.current()
      })
      // Hovering a line or station highlights it and shows a pointer. A line is also reported to
      // the parent, which highlights its item in the list.
      map.on('mousemove', (event) => {
        const layers = HOVER_LAYERS.filter((id) => map.getLayer(id))
        const hit = layers.length > 0 ? map.queryRenderedFeatures(event.point, { layers })[0] : undefined
        const isStation = hit?.layer.id === STOP_LAYER_ID || hit?.layer.id === STOP_ALL_LAYER_ID || hit?.layer.id === PILL_LAYER_ID
        const key = hit?.properties.lineKey
        const name = hit?.properties.name
        const stationLines = hit?.properties.lines
        const nextLine = hit && !isStation && typeof key === 'string' ? key : null
        const nextName = hit && isStation && typeof name === 'string' && name !== '' ? name : null
        const nextStationLines = nextName !== null && Array.isArray(stationLines) ? stationLines.map(String) : []
        map.getCanvas().style.cursor = hit ? 'pointer' : ''
        if (nextLine === reportedLine && nextName === hoverName) return
        reportedLine = nextLine
        hoverName = nextName
        hoverStationLines = nextStationLines
        setHoveredLine(nextLine)
        applyHighlight.current()
      })
      map.on('mouseout', () => {
        if (reportedLine === null && hoverName === null) return
        reportedLine = null
        hoverName = null
        hoverStationLines = []
        setHoveredLine(null)
        applyHighlight.current()
      })
      applyHighlight.current()
      void loadLines()
    })
    map.on('moveend', () => {
      writeHash()
      publishVisible()
      clearTimeout(debounce)
      debounce = setTimeout(() => void loadLines(), MOVE_DEBOUNCE_MS)
    })
    map.on('error', (event) => console.error('MapLibre error:', event.error))
    map.addControl(new maplibregl.NavigationControl(), 'top-right')

    // The position is asked for only on a click, never on load. The marker is a small dot, not a pin.
    let locating = false
    let marker: maplibregl.Marker | null = null
    let closed = false
    const locateControl = new LocateControl(
      () => {
        if (!navigator.geolocation) {
          setLocateError('Location is not available in this browser.')
          return
        }
        locating = true
        locateControl.setBusy(true)
        setLocateError(null)
        navigator.geolocation.getCurrentPosition(
          (position) => {
            locating = false
            locateControl.setBusy(false)
            if (closed) return
            const { latitude: lat, longitude: lon } = position.coords
            if (!marker) {
              const element = document.createElement('div')
              element.className = 'locate-marker'
              element.setAttribute('aria-label', 'Your position')
              marker = new maplibregl.Marker({ element }).setLngLat([lon, lat]).addTo(map)
            } else {
              marker.setLngLat([lon, lat])
            }
            map.flyTo({ center: [lon, lat], zoom: LOCATE_ZOOM, padding: cameraPadding(window.innerWidth) })
          },
          (error) => {
            locating = false
            locateControl.setBusy(false)
            if (closed) return
            setLocateError(locateErrorMessage(error.code))
          },
          { enableHighAccuracy: false, timeout: LOCATE_TIMEOUT_MS, maximumAge: 60_000 },
        )
      },
      () => locating,
    )
    map.addControl(locateControl, 'top-right')
    return () => {
      closed = true
      clearTimeout(debounce)
      lineRequest.abort()
      controller?.abort()
      mapRef.current = null
      marker?.remove()
      map.remove()
    }
  }, [setKnown, setSelectedId, setHoveredLine, setVisible, reloadRef, redrawRef, savedRef, refreshItemRef, reloadLineRef, draftRef, viewRef, setModesOnMap, setLoading])

  // The entrances of the selected station are drawn as icons, from the zoom where stops are drawn.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    let cancelled = false
    const apply = async () => {
      await ensureEntranceIcons(map, entranceSymbol).catch(() => undefined)
      if (cancelled || !map.getStyle()) return
      if (!map.getSource(ENTRANCE_SOURCE_ID)) {
        map.addSource(ENTRANCE_SOURCE_ID, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
        map.addLayer({
          id: ENTRANCE_LAYER_ID,
          type: 'symbol',
          source: ENTRANCE_SOURCE_ID,
          minzoom: STOP_MIN_ZOOM,
          layout: {
            // Small tiles show only how the entrance is used; from zoom 18 the marker also shows the transport mode.
            'icon-image': ['step', ['zoom'], ['get', 'icon'], ENTRANCE_LARGE_ZOOM, ['get', 'iconLarge']],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'text-field': ['step', ['zoom'], '', 17, ['get', 'code']],
            'text-font': ['Noto Sans Regular'],
            'text-size': 11,
            'text-offset': [0, 1.4],
            'text-anchor': 'top',
          },
          paint: { 'text-color': '#1b2430', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
        })
      }
      map.getSource<maplibregl.GeoJSONSource>(ENTRANCE_SOURCE_ID)?.setData(withSymbol(map, entrances, entranceSymbol))
    }
    const run = () => void apply()
    if (map.isStyleLoaded()) run()
    else map.once('idle', run)
    return () => {
      cancelled = true
      map.off('idle', run)
    }
  }, [entrances, entranceSymbol])

  // A place or line chosen in the search moves the map there. The map then loads the lines of the new view.
  useEffect(() => {
    if (target?.bounds) {
      const { top, bottom, left, right } = cameraPadding(window.innerWidth)
      const margin = 48
      mapRef.current?.fitBounds(target.bounds, { padding: { top: top + margin, bottom: bottom + margin, left: left + margin, right: right + margin }, maxZoom: BOUNDS_MAX_ZOOM })
    } else if (target)
      mapRef.current?.flyTo({
        center: [target.lon, target.lat],
        zoom: target.zoom,
        padding: target.restore ? NO_PADDING : cameraPadding(window.innerWidth),
      })
  }, [target])


  // Inline style: MapLibre's own stylesheet sets position: relative on the
  // container with the same specificity, which would collapse the map to 0px.
  return (
    <>
      <div ref={container} className="map" style={{ position: 'absolute', inset: 0 }} />
      {zoomedOut && <p className="zoom-hint">Zoom in to see lines.</p>}
      {waitSeconds !== null && (
        <p className="zoom-hint" role="status">
          Rate limited by OpenStreetMap, retrying in {waitSeconds} s.
        </p>
      )}
      {locateError && (
        <p className="zoom-hint" role="alert">
          {locateError}
        </p>
      )}
      {loadError && (
        <div className="map-notice" role="alert">
          <span>{loadError}</span>
          <Button variant="neutral" size="sm" onClick={() => retry.current()}>
            Try again
          </Button>
        </div>
      )}
    </>
  )
}
