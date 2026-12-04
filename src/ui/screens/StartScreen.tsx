import { useEffect, useMemo, useRef, useState } from 'react'
import { stationDetails, stationEntrancesToGeoJSON } from '@/core/data/geojson'
import { type RouteSource } from '@/core/data/route'
import { keyOf, type OsmElement, type RefKey } from '@/core/osm/model'
import { groupLines, lineHeader, lineKey, lineVariants } from '@/core/data/lines'
import { type MapPosition } from '@/core/map/position'
import { MapView, type MapTarget } from '@/ui/map/MapView'
import { LineView } from '@/ui/panel/LineView'
import { HistoryPill } from '@/ui/edits/HistoryPill'
import { UploadDialog } from '@/ui/edits/UploadDialog'
import { ChangesView } from '@/ui/panel/ChangesView'
import { useNetworkSymbol } from '@/ui/components/useNetworkSymbol'
import { useDrafts } from '@/ui/edits/useDrafts'
import { StationView } from '@/ui/panel/StationView'
import { ObjectView } from '@/ui/objects/ObjectView'
import { objectInfo, roleIn } from '@/ui/objects/object-info'
import { haloOf } from '@/core/map/halo'
import { displayLineName } from '@/ui/format'
import { AccountChip } from '@/ui/auth/AccountChip'
import { resolvePanelView } from '@/core/map/panel-view'
import { LeftColumn } from '@/ui/panel/LeftColumn'
import { LinesView } from '@/ui/panel/LinesView'
import { usePlaceSearch } from '@/ui/panel/usePlaceSearch'
import { useSelection } from './useSelection'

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
  // The line under the pointer, on the map or in the list. Both highlight it.
  const [hoveredLine, setHoveredLine] = useState<string | null>(null)
  // Each line is listed under its route_master's name and colour, or its own when it has none.
  const lines = groupLines(visible).map((group) => [lineHeader(group[0]), ...group.slice(1)])
  const reloadRef = useRef<() => void>(() => {})
  // Set by the map: redraws the routes that hold an object, and records objects an upload saved.
  const redrawRef = useRef<(key: RefKey) => void>(() => undefined)
  const savedRef = useRef<(elements: OsmElement[]) => Promise<void>>(() => Promise.resolve())
  // Set by the map: fetches one route from the OSM API again, keeping the pending edits on top.
  const refreshItemRef = useRef<(id: number) => void>(() => {})
  const reloadLineRef = useRef<(id: number) => Promise<void>>(async () => {})
  const [lineReloading, setLineReloading] = useState(false)
  // Pending tag edits. Each one is drawn on the map and in the lists as soon as it is made.
  const [changesOpen, setChangesOpen] = useState(false)
  // Whether the review and save dialog is open.
  const [reviewOpen, setReviewOpen] = useState(false)
  const drafts = useDrafts((key) => redrawRef.current(key))
  const draftRef = useRef(drafts.view)
  // Once every edit is reverted or saved, the Changes view closes, so it does not reopen on the next edit.
  if (drafts.pending.length === 0 && changesOpen) setChangesOpen(false)
  const viewRef = useRef<() => MapPosition | null>(() => null)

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

  // The selected line, station and the effects that keep them in step with the map and the link.
  const { selectedRoute, variants, stationList, stationIndex, selectedStop, setSelectedStop, selectedObjectKey, selectObject, openStop, clearAll, selectLine, chooseLine, chooseStop, routeOpen, setRouteOpen } = useSelection(
    known,
    viewRef,
    refreshItemRef,
    setTarget,
  )
  const view = resolvePanelView({
    hasLine: !!selectedRoute,
    hasStation: !!selectedRoute && !!selectedStop && stationIndex >= 0,
    hasObject: selectedObjectKey !== null,
    changesOpen,
    pendingCount: drafts.pending.length,
  })

  // From the Changes view: opens the line of a pending edit and moves the map to it.
  const goToRelation = (relationId: number) => {
    const route = known.find((candidate) => candidate.id === relationId)
    if (route) {
      setChangesOpen(false)
      chooseLine(lineVariants(known, route.id))
    }
  }

  const entrances = useMemo(() => (selectedRoute && selectedStop ? stationEntrancesToGeoJSON(selectedRoute, selectedStop) : null), [selectedRoute, selectedStop])

  const halo = useMemo(() => haloOf(known, selectedObjectKey), [known, selectedObjectKey])

  const entranceSymbol = useNetworkSymbol(selectedRoute?.tags)

  return (
    <>
      <MapView
        target={target}
        entrances={entrances}
        entranceSymbol={entranceSymbol}
        onSelectObject={selectObject}
        onZoomTo={setTarget}
        onClear={clearAll}
        halo={halo}
        setKnown={setKnown}
        setSelectedId={selectLine}
        selectedKey={selectedRoute ? lineKey(selectedRoute) : null}
        selectedRouteId={selectedRoute?.id ?? null}
        focusRouteId={routeOpen ? selectedRoute?.id ?? null : null}
        hoveredKey={hoveredLine}
        setHoveredLine={setHoveredLine}
        setVisible={setVisible}
        reloadRef={reloadRef}
        redrawRef={redrawRef}
        savedRef={savedRef}
        refreshItemRef={refreshItemRef}
        reloadLineRef={reloadLineRef}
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
          routeOpen={routeOpen}
          onOpenRoute={(variant) => {
            setSelectedStop(null)
            selectLine(variant.id)
            setRouteOpen(true)
          }}
          onCloseRoute={() => {
            setSelectedStop(null)
            setRouteOpen(false)
          }}
          onChooseStop={openStop}
          onFocusIssue={(at) => (at.stop ? chooseStop(at.stop) : setTarget({ lat: at.lat, lon: at.lon, zoom: 15, id: Date.now() }))}
          onBack={() => {
            setSelectedStop(null)
            selectLine(null)
          }}
          reloading={lineReloading}
          onReload={() => {
            setLineReloading(true)
            void reloadLineRef.current(selectedRoute.id).finally(() => setLineReloading(false))
          }}
          baseOf={(key) => drafts.pending.find((change) => change.key === key)?.base.tags}
          onEdit={drafts.edit}
        />
        ) : null}
        changes={
          <ChangesView
            pending={drafts.pending}
            onBack={() => setChangesOpen(false)}
            onGoTo={(ref) => ref.type === 'relation' && goToRelation(ref.id)}
            onRevert={drafts.discard}
            onRevertAll={drafts.discardAll}
            onReview={() => setReviewOpen(true)}
          />
        }
        station={selectedRoute && selectedStop && stationIndex >= 0 ? (
        <StationView
          stop={selectedStop}
          route={selectedRoute}
          details={stationDetails(variants, selectedRoute, selectedStop)}
          position={stationIndex + 1}
          total={stationList.length}
          lineName={displayLineName(lineHeader(selectedRoute))}
          onBack={() => setSelectedStop(null)}
          onSelectObject={selectObject}
        />
        ) : null}
        object={selectedObjectKey ? (
        <ObjectView
          info={objectInfo(selectedObjectKey, known, selectedRoute ?? null)}
          context={selectedRoute && roleIn(selectedRoute, selectedObjectKey) !== undefined ? selectedRoute : null}
          onSelectObject={selectObject}
          backLabel={selectedRoute ? displayLineName(lineHeader(selectedRoute)) : 'Lines'}
          onBack={() => selectObject(null)}
          onOpenRoute={(route, key) => {
            selectLine(route.id)
            selectObject(key)
          }}
        />
        ) : null}
      />
      {reviewOpen && (
        <UploadDialog
          changes={drafts.pending}
          onClose={() => setReviewOpen(false)}
          onSaved={(changes, result) => {
            drafts.saved(changes.map((change) => change.key))
            void savedRef.current(result.saved)
            for (const change of changes) if (change.ref.type === 'relation') refreshItemRef.current(change.ref.id)
          }}
          onReload={() => {
            setReviewOpen(false)
            reloadRef.current()
          }}
          onResolve={(server, tags) => {
            // The conflicting object restarts from the server's copy, so the kept tags are the new base.
            const key = keyOf(server)
            const change = drafts.pending.find((candidate) => candidate.key === key)
            drafts.discard(key)
            drafts.edit(server, { ...server, tags }, null, change?.name ?? `${server.type} ${server.id}`)
          }}
        />
      )}
    </>
  )
}
