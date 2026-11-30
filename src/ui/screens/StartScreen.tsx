import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { stationDetails, type RouteSource, type Stop } from '@/core/data/geojson'
import { groupLines, lineHeader, lineKey, lineVariants, routeCentre } from '@/core/data/lines'
import { formatHash, parseSelection, type MapPosition, type Selection } from '@/core/map/position'
import { viewToReturnTo } from '@/core/map/return-view'
import { MapView, type MapTarget } from '@/ui/map/MapView'
import { LineView } from '@/ui/panel/LineView'
import { HistoryPill } from '@/ui/edits/HistoryPill'
import { UploadDialog } from '@/ui/edits/UploadDialog'
import { ChangesView } from '@/ui/panel/ChangesView'
import { useDrafts } from '@/ui/edits/useDrafts'
import { StationView } from '@/ui/panel/StationView'
import { displayLineName } from '@/ui/format'
import { AccountChip } from '@/ui/auth/AccountChip'
import { resolvePanelView } from '@/core/map/panel-view'
import { LeftColumn } from '@/ui/panel/LeftColumn'
import { LinesView } from '@/ui/panel/LinesView'
import { usePlaceSearch } from '@/ui/panel/usePlaceSearch'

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
  const [target, setTarget] = useState<MapTarget | undefined>()
  const search = usePlaceSearch((place) => setTarget({ lat: place.lat, lon: place.lon, zoom: 13, id: Date.now() }))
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
  const reloadRef = useRef<() => void>(() => {})
  const cacheRef = useRef<(id: number, tags: Record<string, string>, persist: boolean, version?: number) => Promise<void>>(() => Promise.resolve())
  // Set by the map: fetches one route from the OSM API again, keeping the pending edits on top.
  const refreshItemRef = useRef<(id: number) => void>(() => {})
  // Pending tag edits. Each one is drawn on the map and in the lists as soon as it is made.
  const [changesOpen, setChangesOpen] = useState(false)
  // Whether the review and save dialog is open.
  const [reviewOpen, setReviewOpen] = useState(false)
  const drafts = useDrafts((id, tags) => void cacheRef.current(id, tags, false))
  const draftRef = useRef(drafts.view)
  // Once every edit is reverted or saved, the Changes view closes, so it does not reopen on the next edit.
  if (drafts.pending.length === 0 && changesOpen) setChangesOpen(false)
  const viewRef = useRef<() => MapPosition | null>(() => null)
  // The id of the selected line, mirrored for the map's click handler. The view from when the line was opened.
  const selectedIdRef = useRef<number | null>(null)
  const savedViewRef = useRef<MapPosition | null>(null)
  // The station named in the link, kept until its line is loaded.
  const pendingStation = useRef<string | null>(parseSelection(window.location.hash).station)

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
    if (route) {
      setChangesOpen(false)
      chooseLine(lineVariants(known, route.id))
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
      <HistoryPill
        drafts={drafts}
        changesOpen={view === 'changes'}
        onToggleChanges={() => setChangesOpen((open) => !open)}
        onSave={() => setReviewOpen(true)}
      />
      <LeftColumn
        view={view}
        lines={
          <LinesView
            search={search}
            modesOnMap={modesOnMap}
            hiddenModes={hiddenModes}
            onToggleMode={(mode) => setHiddenModes((previous) => toggled(previous, mode))}
            lines={lines}
            loading={loading}
            onReload={() => reloadRef.current()}
            hoveredLine={hoveredLine}
            setHoveredLine={setHoveredLine}
            onChooseLine={chooseLine}
          />
        }
        line={selectedRoute ? (
        <LineView
          line={selectedRoute}
          variants={variants}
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
        changes={
          <ChangesView
            pending={drafts.pending}
            onBack={() => setChangesOpen(false)}
            onGoTo={goToRelation}
            onRevert={drafts.discard}
            onRevertAll={drafts.discardAll}
            onReview={() => setReviewOpen(true)}
          />
        }
        station={selectedRoute && selectedStop && stationIndex >= 0 ? (
        <StationView
          stop={selectedStop}
          details={stationDetails(variants, selectedRoute, selectedStop)}
          position={stationIndex + 1}
          total={stationList.length}
          lineName={displayLineName(lineHeader(selectedRoute))}
          onBack={() => setSelectedStop(null)}
        />
        ) : null}
      />
      {reviewOpen && (
        <UploadDialog
          changes={drafts.pending}
          onClose={() => setReviewOpen(false)}
          onSaved={(changes, result) => {
            drafts.saved(changes.map((change) => change.relationId))
            for (const change of changes) {
              void cacheRef.current(change.relationId, change.tags, true, result.versions[change.relationId])
              refreshItemRef.current(change.relationId)
            }
          }}
          onReload={() => {
            setReviewOpen(false)
            reloadRef.current()
          }}
          onResolve={(relationId, tags, server) => {
            // The conflicting relation restarts from the server's copy, so the kept tags are the new base.
            const change = drafts.pending.find((candidate) => candidate.relationId === relationId)
            drafts.discard(relationId)
            drafts.edit(relationId, server, tags, null, change?.name ?? `Relation ${relationId}`)
          }}
        />
      )}
    </>
  )
}
