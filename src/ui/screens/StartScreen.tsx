import { cn } from '@/lib/utils'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { config } from '@/core/config'
import { modeLabel, type RouteSource, type Stop } from '@/core/data/geojson'
import { groupLines, lineColour, lineHeader, lineKey, lineVariants, routeCentre } from '@/core/data/lines'
import { searchPlaces, type Place } from '@/core/data/nominatim'
import { describeError } from '@/core/data/route-loader'
import { MapView, type MapTarget } from '@/ui/map/MapView'
import { LinePanel } from '@/ui/map/LinePanel'
import { displayLineName } from '@/ui/format'
import { StationPanel } from '@/ui/map/StationPanel'
import { Badge } from '@/ui/components/ui/badge'
import { Button } from '@/ui/components/ui/button'
import { Card } from '@/ui/components/ui/card'

// A floating panel over the full-screen map. Place search goes to Nominatim on Enter and lists the matches.
// The list shows the lines on screen, from the routes already loaded, so it needs no request.
export function StartScreen() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const [resultsOpen, setResultsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const searchRef = useRef<HTMLDivElement>(null)
  const searchCount = useRef(0)
  const [target, setTarget] = useState<MapTarget | undefined>()
  const [known, setKnown] = useState<RouteSource[]>([])
  const [visible, setVisible] = useState<RouteSource[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  // The line under the pointer, on the map or in the list. Both highlight it.
  const [hoveredLine, setHoveredLine] = useState<string | null>(null)
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null)
  // Each line is listed under its route_master's name and colour, or its own when it has none.
  const lines = groupLines(visible).map((group) => [lineHeader(group[0]), ...group.slice(1)])
  const reloadRef = useRef<() => void>(() => {})
  const listOpen = resultsOpen && results !== null

  // A click anywhere outside the search field closes its results.
  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!searchRef.current?.contains(event.target as Node)) setResultsOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [])
  const selectedRoute = known.find((route) => route.id === selectedId)
  const variants = selectedRoute ? lineVariants(known, selectedRoute.id) : []
  const stationList = selectedRoute ? (selectedRoute.stops ?? []).filter((stop) => stop.name) : []
  const stationIndex = selectedStop ? stationList.findIndex((stop) => stop.key === selectedStop.key) : -1

  // A station moves the map to it and opens its panel.
  const chooseStop = (stop: Stop) => {
    setSelectedStop(stop)
    setTarget({ lat: stop.lat, lon: stop.lon, zoom: 15, id: Date.now() })
  }


  // Picking a line opens its card and moves the map to the middle of the line.
  const chooseLine = (group: RouteSource[]) => {
    setSelectedStop(null)
    setSelectedId(group[0].id)
    const centre = routeCentre(group[0])
    if (centre) setTarget({ ...centre, zoom: 13, id: Date.now() })
  }

  // Moves the map to a place from the results and closes the list.
  const choosePlace = (place: Place) => {
    setResultsOpen(false)
    setActiveIndex(-1)
    setTarget({ lat: place.lat, lon: place.lon, zoom: 13, id: Date.now() })
    setStatus(place.name)
  }

  // Nominatim is asked only when the user submits, never while typing.
  const search = async (event: FormEvent) => {
    event.preventDefault()
    const text = query.trim()
    if (!text) return
    const request = ++searchCount.current
    setResultsOpen(true)
    setResults(null)
    setActiveIndex(-1)
    setStatus('Searching…')
    try {
      const places = await searchPlaces(text, config.nominatimUrl)
      if (request !== searchCount.current) return
      setResults(places)
      setStatus('')
    } catch (error) {
      if (request !== searchCount.current) return
      console.error('Place search failed:', error)
      setResultsOpen(false)
      setStatus(`Search failed: ${describeError(error)}.`)
    }
  }

  // Arrow keys move through the results, Enter picks the highlighted one (or searches), Esc closes the list.
  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && listOpen) {
      event.preventDefault()
      setResultsOpen(false)
      return
    }
    if (!listOpen || !results?.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1))
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      choosePlace(results[activeIndex])
    }
  }

  return (
    <>
      <MapView
        target={target}
        setKnown={setKnown}
        setSelectedId={setSelectedId}
        selectedKey={selectedRoute ? lineKey(selectedRoute) : null}
        hoveredKey={hoveredLine}
        setHoveredLine={setHoveredLine}
        setVisible={setVisible}
        reloadRef={reloadRef}
      />
      {selectedRoute ? (
        <LinePanel
          line={selectedRoute}
          variants={variants}
          selectedStopKey={selectedStop?.key ?? null}
          onChooseVariant={(variant) => {
            setSelectedStop(null)
            setSelectedId(variant.id)
          }}
          onChooseStop={chooseStop}
          onBack={() => {
            setSelectedStop(null)
            setSelectedId(null)
          }}
        />
      ) : (
      <Card className="absolute top-4 left-4 z-10 w-[min(320px,calc(100vw-32px))] gap-0 p-4">
        <header className="mb-3 flex items-baseline justify-between">
          <span className="text-base font-semibold tracking-tight">OSM Transit Editor</span>
          <Badge variant="outline" className="font-normal">Read-only</Badge>
        </header>
        <form onSubmit={search} className="grid gap-1.5">
          <label htmlFor="place-search" className="text-xs font-medium text-muted-foreground">
            Go to a place
          </label>
          <div ref={searchRef} className="relative">
            <input
              id="place-search"
              type="search"
              role="combobox"
              autoComplete="off"
              aria-expanded={listOpen}
              aria-controls="place-results"
              aria-activedescendant={listOpen && activeIndex >= 0 ? `place-result-${activeIndex}` : undefined}
              placeholder="e.g. Rio de Janeiro"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setResultsOpen(false)
              }}
              onKeyDown={onSearchKey}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
            />
            {listOpen && (
              <ul
                id="place-results"
                role="listbox"
                aria-label="Place results"
                className="absolute top-full right-0 left-0 z-20 mt-1 grid max-h-[40vh] gap-0.5 overflow-y-auto rounded-md border border-border bg-background p-1 shadow-md"
              >
                {results.length === 0 && <li className="px-2 py-1.5 text-[13px] text-muted-foreground">No results</li>}
                {results.map((place, index) => (
                  <li
                    key={`${place.lat},${place.lon}`}
                    id={`place-result-${index}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choosePlace(place)}
                    className={cn(
                      'cursor-pointer rounded-sm px-2 py-1.5 text-[13px] leading-snug text-foreground',
                      index === activeIndex && 'bg-muted',
                    )}
                  >
                    {place.name}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </form>
        <div className="mt-4 grid gap-2">
          <div className="flex min-w-0 items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Lines on screen</span>
            <Button variant="ghost" size="sm" className="-my-1 -mr-2 h-7 px-2 text-xs text-muted-foreground" onClick={() => reloadRef.current()}>
              ↻ Reload
            </Button>
          </div>
          {lines.length === 0 && (
            <p className="text-[13px] text-muted-foreground">No lines on screen. Zoom in or pan to load some.</p>
          )}
          {lines.length > 0 && (
            <ul className="grid max-h-[40vh] min-w-0 gap-1.5 overflow-x-hidden overflow-y-auto">
              {lines.map((group) => (
                <li key={group[0].id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => chooseLine(group)}
                    onMouseEnter={() => setHoveredLine(lineKey(group[0]))}
                    onMouseLeave={() => setHoveredLine(null)}
                    onFocus={() => setHoveredLine(lineKey(group[0]))}
                    onBlur={() => setHoveredLine(null)}
                    title={displayLineName(group[0])}
                    className={cn(
                      'flex w-full min-w-0 cursor-pointer items-center gap-3 overflow-hidden rounded-md border border-border bg-background px-3 py-2 text-left text-sm hover:bg-muted',
                      hoveredLine === lineKey(group[0]) && 'bg-muted ring-1 ring-ring',
                    )}
                  >
                    <span
                      className="inline-flex min-w-7 justify-center rounded-md px-1.5 py-0.5 text-xs font-bold text-white"
                      style={{ background: lineColour(group[0]) }}
                    >
                      {group[0].tags.ref || '?'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{displayLineName(group[0])}</span>
                      <span className="block truncate text-xs text-muted-foreground">{modeLabel(group[0])}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {status && (
          <p role="status" className="mt-3 text-xs text-muted-foreground">
            {status}
          </p>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">
          Place search by Nominatim. Map data © OpenStreetMap contributors.
        </p>
      </Card>
      )}
      {selectedRoute && selectedStop && stationIndex >= 0 && (
        <StationPanel
          stop={selectedStop}
          position={stationIndex + 1}
          total={stationList.length}
          onClose={() => setSelectedStop(null)}
        />
      )}
    </>
  )
}
