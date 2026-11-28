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
      <div className="absolute top-4 left-4 z-10 w-[min(400px,calc(100vw-32px))] rounded-[10px] border border-[#D9DDE3] bg-[#FFFFFF] text-[#1B2430] shadow-[0_4px_16px_rgba(27,36,48,0.12)]">
        <form onSubmit={search}>
          <label htmlFor="place-search" className="sr-only">
            Go to a place
          </label>
          <div ref={searchRef} className="flex items-center gap-2 px-3 py-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="flex-none">
              <circle cx="7" cy="7" r="4.5" fill="none" stroke="#5B6572" strokeWidth="1.6" />
              <path d="M10.5 10.5 L14 14" stroke="#5B6572" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <div className="relative min-w-0 flex-1">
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
                className="h-[30px] w-full border-0 bg-transparent p-0 text-sm text-[#1B2430] placeholder:text-[#5B6572] outline-none focus-visible:outline-2 focus-visible:outline-[#2457D6]"
              />
              {listOpen && (
                <ul
                  id="place-results"
                  role="listbox"
                  aria-label="Place results"
                  className="absolute top-full right-0 left-0 z-20 mt-2 grid max-h-[40vh] gap-0.5 overflow-y-auto rounded-md border border-[#D9DDE3] bg-[#FFFFFF] p-1 shadow-[0_4px_16px_rgba(27,36,48,0.12)]"
                >
                  {results.length === 0 && <li className="px-2 py-1.5 text-[13px] text-[#5B6572]">No results</li>}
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
                        'cursor-pointer rounded px-2 py-1.5 text-[13px] leading-snug text-[#1B2430]',
                        index === activeIndex && 'bg-[#F3F6FD]',
                      )}
                    >
                      {place.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </form>
        <div className="flex items-center justify-between border-t border-[#EEF0F3] px-3.5 pt-2.5 pb-2">
          <span className="text-[11px] font-semibold tracking-wider text-[#5B6572] uppercase">Lines on screen</span>
          <button
            type="button"
            onClick={() => reloadRef.current()}
            className="h-7 rounded px-2 text-xs text-[#5B6572] hover:bg-[#F3F6FD] focus-visible:outline-2 focus-visible:outline-[#2457D6]"
          >
            ↻ Reload
          </button>
        </div>
        {lines.length === 0 && (
          <p className="border-t border-[#EEF0F3] px-3.5 py-2.5 text-[13px] text-[#5B6572]">
            No lines on screen. Zoom in or pan to load some.
          </p>
        )}
        {lines.length > 0 && (
          <ul className="max-h-[40vh] min-w-0 overflow-x-hidden overflow-y-auto">
            {lines.map((group) => (
              <li key={group[0].id} className="min-w-0 border-t border-[#EEF0F3]">
                <button
                  type="button"
                  onClick={() => chooseLine(group)}
                  onMouseEnter={() => setHoveredLine(lineKey(group[0]))}
                  onMouseLeave={() => setHoveredLine(null)}
                  onFocus={() => setHoveredLine(lineKey(group[0]))}
                  onBlur={() => setHoveredLine(null)}
                  title={displayLineName(group[0])}
                  className={cn(
                    'flex w-full min-w-0 cursor-pointer items-center gap-2.5 overflow-hidden bg-[#FFFFFF] px-3.5 py-2.5 text-left hover:bg-[#F3F6FD] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#2457D6]',
                    hoveredLine === lineKey(group[0]) && 'bg-[#F3F6FD]',
                  )}
                >
                  <span
                    className="inline-flex min-w-5 flex-none justify-center rounded px-1.5 py-0.5 text-[11px] font-bold text-[#1B2430]"
                    style={{ background: lineColour(group[0]) }}
                  >
                    {group[0].tags.ref || '?'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{displayLineName(group[0])}</span>
                    <span className="block truncate text-xs text-[#5B6572]">{modeLabel(group[0])}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {status && (
          <p role="status" className="border-t border-[#EEF0F3] px-3.5 py-2 text-xs text-[#5B6572]">
            {status}
          </p>
        )}
        <p className="rounded-b-[10px] border-t border-[#E6E9ED] bg-[#F9FAFB] px-3.5 py-2 text-[11px] text-[#5B6572]">
          Place search by Nominatim. Map data © OpenStreetMap contributors.
        </p>
      </div>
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
