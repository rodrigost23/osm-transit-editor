import { cn } from '@/lib/utils'
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type SetStateAction } from 'react'
import { config } from '@/core/config'
import { modeLabel, modeName, stationDetails, type RouteSource, type Stop } from '@/core/data/geojson'
import { groupByMode, groupLines, lineColour, lineHeader, lineKey, lineVariants, routeCentre } from '@/core/data/lines'
import { searchPlaces, type Place } from '@/core/data/nominatim'
import { describeError } from '@/core/data/route-loader'
import { formatHash, parseSelection, type MapPosition, type Selection } from '@/core/map/position'
import { viewToReturnTo } from '@/core/map/return-view'
import { MapView, type MapTarget } from '@/ui/map/MapView'
import { LinePanel } from '@/ui/map/LinePanel'
import { EditBar } from '@/ui/edits/EditBar'
import { useDrafts } from '@/ui/edits/useDrafts'
import { displayLineName } from '@/ui/format'
import { StationPanel } from '@/ui/map/StationPanel'
import { Panel } from '@/ui/components/Panel'
import { LineBadge } from '@/ui/components/LineBadge'
import { NetworkLogo } from '@/ui/components/NetworkLogo'
import { ModeIcon } from '@/ui/components/ModeIcon'
import { Button } from '@/ui/components/ui/button'
import { AccountChip } from '@/ui/auth/AccountChip'
import { resolvePanelView } from '@/core/map/panel-view'
import { LeftColumn } from '@/ui/panel/LeftColumn'

// A floating panel over the full-screen map. Place search goes to Nominatim on Enter and lists the matches.
// The list shows the lines on screen, from the routes already loaded, so it needs no request.
/** The set with a mode added when it is not there, and removed when it is. */
function toggled(modes: ReadonlySet<string>, mode: string): ReadonlySet<string> {
  const next = new Set(modes)
  if (next.has(mode)) next.delete(mode)
  else next.add(mode)
  return next
}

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
  // The transport modes switched off with the chips under the search, and the modes the map has loaded.
  const [hiddenModes, setHiddenModes] = useState<ReadonlySet<string>>(new Set())
  const [modesOnMap, setModesOnMap] = useState<string[]>([])
  // Set while the map loads lines for the view. The reload button of the lines list shows it.
  const [loading, setLoading] = useState(false)
  const [visible, setVisible] = useState<RouteSource[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  // The line under the pointer, on the map or in the list. Both highlight it.
  const [hoveredLine, setHoveredLine] = useState<string | null>(null)
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null)
  // Each line is listed under its route_master's name and colour, or its own when it has none.
  const lines = groupLines(visible).map((group) => [lineHeader(group[0]), ...group.slice(1)])
  const modes = groupByMode(lines)
  const reloadRef = useRef<() => void>(() => {})
  const cacheRef = useRef<(id: number, tags: Record<string, string>, persist: boolean, version?: number) => Promise<void>>(() => Promise.resolve())
  // Set by the map: fetches one route from the OSM API again, keeping the pending edits on top.
  const refreshItemRef = useRef<(id: number) => void>(() => {})
  // Pending tag edits. Each one is drawn on the map and in the lists as soon as it is made.
  const [changesOpen, setChangesOpen] = useState(false)
  const drafts = useDrafts((id, tags) => void cacheRef.current(id, tags, false))
  const draftRef = useRef(drafts.view)
  const viewRef = useRef<() => MapPosition | null>(() => null)
  // The id of the selected line, mirrored for the map's click handler. The view from when the line was opened.
  const selectedIdRef = useRef<number | null>(null)
  const savedViewRef = useRef<MapPosition | null>(null)
  // The station named in the link, kept until its line is loaded.
  const pendingStation = useRef<string | null>(parseSelection(window.location.hash).station)
  const listOpen = resultsOpen && results !== null

  // Ctrl+Z and Ctrl+Shift+Z undo and redo edits, except inside a text field, where they edit the text.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      event.preventDefault()
      if (event.shiftKey) drafts.redo()
      else drafts.undo()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drafts])

  // Leaving the page with edits that were not uploaded asks first. The edits are kept in the browser either way.
  const hasPending = drafts.pending.length > 0
  useEffect(() => {
    if (!hasPending) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasPending])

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
  const view = resolvePanelView({
    hasLine: !!selectedRoute,
    hasStation: !!selectedRoute && !!selectedStop && stationIndex >= 0,
    changesOpen,
    pendingCount: drafts.pending.length,
  })

  // A station moves the map to it and opens its panel.
  const chooseStop = (stop: Stop) => {
    setSelectedStop(stop)
    setTarget({ lat: stop.lat, lon: stop.lon, zoom: 15, id: Date.now() })
  }
  // Every change of the selected line goes through here. Closing it (← Lines, or a click on the empty map)
  // returns the map to the view saved when the line was opened.
  // Opening a line fetches it again, so its tags are current even when the saved copy is old.
  useEffect(() => {
    if (selectedId !== null) refreshItemRef.current(selectedId)
  }, [selectedId])
  const selectLine = useCallback((value: SetStateAction<number | null>) => {
    const next = typeof value === 'function' ? value(selectedIdRef.current) : value
    selectedIdRef.current = next
    setSelectedId(next)
    if (next === null && savedViewRef.current) {
      setTarget({ ...savedViewRef.current, id: Date.now(), restore: true })
      savedViewRef.current = null
    }
  }, [])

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
  }, [selectedId, selectedStop])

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
    selectLine(group[0].id)
    const centre = routeCentre(group[0])
    if (centre) setTarget({ ...centre, zoom: 13, id: Date.now() })
  }

  // From the Changes panel: opens the line of a pending edit and moves the map to it.
  const goToRelation = (relationId: number) => {
    const route = known.find((candidate) => candidate.id === relationId)
    if (route) chooseLine(lineVariants(known, route.id))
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
        setSelectedId={selectLine}
        selectedKey={selectedRoute ? lineKey(selectedRoute) : null}
        hoveredKey={hoveredLine}
        setHoveredLine={setHoveredLine}
        setVisible={setVisible}
        reloadRef={reloadRef}
        cacheRef={cacheRef}
        refreshItemRef={refreshItemRef}
        draftRef={draftRef}
        viewRef={viewRef}
        hiddenModes={hiddenModes}
        setModesOnMap={setModesOnMap}
        setLoading={setLoading}
      />
      <AccountChip />
      <EditBar
        drafts={drafts}
        onUploaded={(changes, versions) => {
          for (const change of changes) {
            void cacheRef.current(change.relationId, change.tags, true, versions[change.relationId])
            refreshItemRef.current(change.relationId)
          }
        }}
        onReload={() => reloadRef.current()}
        onGoTo={goToRelation}
        open={changesOpen}
        onOpenChange={setChangesOpen}
      />
      <LeftColumn
        view={view}
        lines={
        <Panel size="md" className="absolute top-3 left-3 z-10 max-w-[calc(100%-24px)]">
          <div className="relative border-b border-border-subtle p-3" ref={searchRef}>
            <form onSubmit={search}>
              <label htmlFor="place-search" className="sr-only">
                Go to a place
              </label>
              <div className="flex h-9 items-center gap-2 px-1 text-ink-subtle">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="flex-none text-ink-subtle">
                  <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M10.5 10.5 L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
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
                  className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13px] text-ink placeholder:text-ink-subtle outline-none focus-visible:outline-none"
                />
              </div>
            </form>
            {listOpen && (
              <ul
                id="place-results"
                role="listbox"
                aria-label="Place results"
                className="absolute top-full right-0 left-0 z-20 mt-1 max-h-[40vh] overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-popover"
              >
                {results.length === 0 && <li className="px-2 py-2 text-caption text-ink-subtle">No results for &quot;{query.trim()}&quot;</li>}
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
                      'min-h-10 cursor-pointer rounded-md border px-2 py-2 text-[13px] leading-5 font-semibold',
                      index === activeIndex ? 'border-accent bg-accent-tint' : 'border-transparent',
                    )}
                  >
                    {place.name}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {modesOnMap.length > 1 && (
            <div className="flex flex-wrap gap-1.5 border-b border-border-subtle p-3" role="group" aria-label="Transport modes">
              {modesOnMap.map((mode) => {
                const on = !hiddenModes.has(mode)
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setHiddenModes((previous) => toggled(previous, mode))}
                    className={cn(
                      'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] leading-4 font-medium transition-colors duration-120 ease-out focus-visible:outline-none focus-visible:shadow-focus',
                      on ? 'border-transparent bg-surface-inverse text-ink-inverse' : 'border-border bg-surface text-ink-muted hover:bg-surface-hover',
                    )}
                  >
                    <ModeIcon mode={mode} />
                    {modeName(mode)}
                  </button>
                )
              })}
            </div>
          )}
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 pt-3 pb-2.5">
              <div className="min-w-0">
                <h2 className="text-[14px] leading-5 font-semibold">Lines on screen</h2>
                <p className="text-caption text-ink-subtle">{lines.length} lines</p>
              </div>
              <Button variant="ghost" size="sm" aria-busy={loading} onClick={() => reloadRef.current()}>
                {loading ? (
                  <>
                    <span aria-hidden className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                    Loading…
                  </>
                ) : (
                  '↻ Reload'
                )}
              </Button>
            </div>
            {lines.length === 0 && (
              <p className="border-b border-border-subtle px-4 py-3 text-[13px] text-ink-subtle">
                No lines on screen. Zoom in or pan to load some.
              </p>
            )}
            {lines.length > 0 && (
              <ul className="max-h-[40vh] min-w-0 overflow-x-hidden overflow-y-auto">
                {modes.map((section) => (
                  <Fragment key={section.mode || 'other'}>
                    {modes.length > 1 && (
                      <li role="presentation" className="border-b border-border-subtle bg-surface-sunken px-4 py-1">
                        <span className="ui-overline">{modeName(section.mode)}</span>
                      </li>
                    )}
                    {section.lines.map((group) => {
                  const hovered = hoveredLine === lineKey(group[0])
                  return (
                    <li key={group[0].id} className="min-w-0 border-b border-border-subtle last:border-b-0">
                      <button
                        type="button"
                        onClick={() => chooseLine(group)}
                        onMouseEnter={() => setHoveredLine(lineKey(group[0]))}
                        onMouseLeave={() => setHoveredLine(null)}
                        onFocus={() => setHoveredLine(lineKey(group[0]))}
                        onBlur={() => setHoveredLine(null)}
                        title={displayLineName(group[0])}
                        className={cn(
                          'flex min-h-14 w-full min-w-0 cursor-pointer items-center gap-3 overflow-hidden px-4 py-2 text-left transition-colors duration-120 ease-out focus-visible:outline-none focus-visible:-outline-offset-2 focus-visible:shadow-focus',
                          hovered ? 'bg-surface-hover' : 'bg-surface',
                        )}
                      >
                        <LineBadge colour={lineColour(group[0])} reference={group[0].tags.ref || '?'} className="min-w-7" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] leading-5 font-semibold">{displayLineName(group[0])}</span>
                          <span className="flex min-w-0 items-center gap-1 text-caption leading-4 text-ink-subtle">
                            <NetworkLogo
                              tags={lineHeader(group[0]).tags}
                              size={14}
                              property="P2910"
                              className="flex-none object-contain"
                              fallback={<ModeIcon mode={group[0].tags.route ?? ''} className="flex-none" />}
                            />
                            <span className="truncate">{modeLabel(group[0])}</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                    })}
                  </Fragment>
                ))}
              </ul>
            )}
            {status && (
              <p role="status" className="border-t border-border-subtle px-4 py-2 text-caption text-ink-subtle">
                {status}
              </p>
            )}
            <p className="rounded-b-xl border-t border-border-subtle bg-surface-sunken px-4 py-2 text-caption text-ink-subtle">
              Place search by Nominatim. Map data © OpenStreetMap contributors.
            </p>
          </div>
        </Panel>
        }
        line={selectedRoute ? (
        <LinePanel
          line={selectedRoute}
          variants={variants}
          selectedStopKey={null}
          onChooseVariant={(variant) => {
            setSelectedStop(null)
            selectLine(variant.id)
          }}
          onChooseStop={chooseStop}
          onBack={() => {
            setSelectedStop(null)
            selectLine(null)
          }}
          baseOf={(id) => drafts.pending.find((change) => change.relationId === id)?.base}
          onEdit={drafts.edit}
        />
        ) : null}
        station={selectedRoute && selectedStop && stationIndex >= 0 ? (
        <StationPanel
          stop={selectedStop}
          details={stationDetails(variants, selectedRoute, selectedStop)}
          position={stationIndex + 1}
          total={stationList.length}
          onClose={() => setSelectedStop(null)}
        />
        ) : null}
      />
    </>
  )
}
