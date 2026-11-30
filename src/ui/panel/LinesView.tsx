import { Fragment } from 'react'
import { cn } from '@/lib/utils'
import { modeLabel, modeName, type RouteSource } from '@/core/data/geojson'
import { groupByMode, lineColour, lineHeader, lineKey } from '@/core/data/lines'
import { displayLineName } from '@/ui/format'
import { LineBadge } from '@/ui/components/LineBadge'
import { NetworkLogo } from '@/ui/components/NetworkLogo'
import { ModeIcon } from '@/ui/components/ModeIcon'
import { Button } from '@/ui/components/ui/button'
import { PanelShell } from './PanelShell'
import { PanelHeader } from './PanelHeader'
import { PanelBody } from './PanelBody'
import { PanelMessage } from './PanelMessage'
import type { PlaceSearch } from './usePlaceSearch'
import { ToggleGroup, ToggleGroupItem } from '@/ui/components/ui/toggle-group'

export interface LinesViewProps {
  search: PlaceSearch
  modesOnMap: string[]
  hiddenModes: ReadonlySet<string>
  onToggleMode: (mode: string) => void
  /** Each line as a group of its route variants, the first one carrying the line's name and colour. */
  lines: RouteSource[][]
  loading: boolean
  onReload: () => void
  hoveredLine: string | null
  setHoveredLine: (key: string | null) => void
  onChooseLine: (group: RouteSource[]) => void
}

/** The first view of the left column: the place search, the transport modes and the lines on screen. */
export function LinesView({
  search,
  modesOnMap,
  hiddenModes,
  onToggleMode,
  lines,
  loading,
  onReload,
  hoveredLine,
  setHoveredLine,
  onChooseLine,
}: LinesViewProps) {
  const modes = groupByMode(lines)
  return (
    <PanelShell
      label="Lines on screen"
      header={
        <PanelHeader
          title="Lines on screen"
          subtitle={`${lines.length} lines`}
          trailing={
            <Button variant="ghost" size="sm" aria-busy={loading} onClick={onReload}>
              {loading ? (
                <>
                  <span aria-hidden className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                  Loading…
                </>
              ) : (
                '↻ Reload'
              )}
            </Button>
          }
        />
      }
      footer={
        <p className="rounded-b-xl border-t border-border-subtle bg-surface-sunken px-4 py-2 text-caption text-ink-subtle">
          Place search by Nominatim. Map data © OpenStreetMap contributors.
        </p>
      }
    >
      <div className="flex-none">
        <div className="relative border-b border-border-subtle p-3" ref={search.searchRef}>
          <form onSubmit={search.onSubmit}>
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
                aria-expanded={search.listOpen}
                aria-controls="place-results"
                aria-activedescendant={search.listOpen && search.activeIndex >= 0 ? `place-result-${search.activeIndex}` : undefined}
                placeholder="e.g. Rio de Janeiro"
                value={search.query}
                onChange={(event) => search.onQueryChange(event.target.value)}
                onKeyDown={search.onKeyDown}
                className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13px] text-ink placeholder:text-ink-subtle outline-none focus-visible:outline-none"
              />
            </div>
          </form>
          {search.listOpen && search.results && (
            <ul
              id="place-results"
              role="listbox"
              aria-label="Place results"
              className="absolute top-full right-0 left-0 z-20 mt-1 max-h-[40vh] overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-popover"
            >
              {search.results.length === 0 && (
                <li className="px-2 py-2 text-caption text-ink-subtle">No results for &quot;{search.query.trim()}&quot;</li>
              )}
              {search.results.map((place, index) => (
                <li
                  key={`${place.lat},${place.lon}`}
                  id={`place-result-${index}`}
                  role="option"
                  aria-selected={index === search.activeIndex}
                  onMouseEnter={() => search.setActiveIndex(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => search.choose(place)}
                  className={cn(
                    'min-h-10 cursor-pointer rounded-md border px-2 py-2 text-[13px] leading-5 font-semibold',
                    index === search.activeIndex ? 'border-accent bg-accent-tint' : 'border-transparent',
                  )}
                >
                  {place.name}
                </li>
              ))}
            </ul>
          )}
        </div>
        {modesOnMap.length > 1 && (
          <ToggleGroup
            type="multiple"
            variant="outline"
            size="sm"
            spacing={1.5}
            aria-label="Transport modes"
            value={modesOnMap.filter((mode) => !hiddenModes.has(mode))}
            onValueChange={(values) => {
              // Only the modes whose state changed are toggled; the parent owns the hidden set.
              modesOnMap.forEach((mode) => {
                if (values.includes(mode) === hiddenModes.has(mode)) onToggleMode(mode)
              })
            }}
            className="flex flex-wrap justify-start gap-1.5 border-b border-border-subtle p-3"
          >
            {modesOnMap.map((mode) => (
              <ToggleGroupItem
                key={mode}
                value={mode}
                className="h-7 cursor-pointer rounded-full px-3 text-[12px] leading-4 font-medium data-[state=on]:border-transparent"
              >
                <ModeIcon mode={mode} />
                {modeName(mode)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </div>
      <PanelBody flush>
        {lines.length === 0 && <PanelMessage>No lines on screen. Zoom in or pan to load some.</PanelMessage>}
        {lines.length > 0 && (
          <ul className="min-w-0">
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
                        onClick={() => onChooseLine(group)}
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
        {search.status && (
          <p role="status" className="border-t border-border-subtle px-4 py-2 text-caption text-ink-subtle">
            {search.status}
          </p>
        )}
      </PanelBody>
    </PanelShell>
  )
}
