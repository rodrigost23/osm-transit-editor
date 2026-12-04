// The selected line in the left column. Its page has two tabs: Routes, which opens a route's own page, and Tags,
// which edits the route_master. A route's page has Stations, Tags and Issues, and lights only that route on the map.
import { useState } from 'react'
import { ArrowLeftRight, ExternalLink } from 'lucide-react'
import { modeLabel } from '@/core/data/geojson'
import { masterElement, routeElement, type RouteSource, type Stop } from '@/core/data/route'
import { refKey, type RefKey } from '@/core/osm/model'
import { lineColour, lineHeader } from '@/core/data/lines'
import { ROUTE_SET } from '@/core/osm/route-fields'
import { checkTags, type TagEntry } from '@/core/osm/tags'
import { checkStructure, type IssueAt } from '@/core/osm/structure'
import { loadToken } from '@/core/auth/storage'
import { browserStorage } from '@/ui/auth/browser-storage'
import { displayLineName, routeLabel } from '@/ui/format'
import { LineBadge } from '@/ui/components/LineBadge'
import { NetworkLogo } from '@/ui/components/NetworkLogo'
import { Button } from '@/ui/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/ui/components/ui/tabs'
import { Badge } from '@/ui/components/ui/badge'
import { PanelShell } from './PanelShell'
import { PanelHeader } from './PanelHeader'
import { ReloadButton } from './ReloadButton'
import { PanelMessage } from './PanelMessage'
import { TagsForm, type TagsFormProps } from './TagsForm'
import { osmLink } from './osm-link'
import { MasterEditor } from './line/MasterEditor'
import { RouteList } from './line/RouteList'
import { StationsSection } from './line/StationsSection'
import { IssuesSection } from './line/IssuesSection'
import { reverseVariant } from './line/variants'

type LineTab = 'routes' | 'tags'
type Section = 'stations' | 'tags' | 'issues'

/** Tags that the routes of a line usually share. Edited on the line, they can be applied to every route as well. */
const SHARED_KEYS = ['colour', 'network', 'operator']

export interface LineViewProps {
  /** The selected route. Its line is the one shown. */
  line: RouteSource
  /** Every route of the line, one per direction. */
  variants: RouteSource[]
  /** Whether the selected route's own page is open. */
  routeOpen: boolean
  onOpenRoute: (variant: RouteSource) => void
  onCloseRoute: () => void
  onChooseStop: (stop: Stop) => void
  /** Shows a place of a problem on the map, opening its stop when it is one. */
  onFocusIssue: (at: IssueAt) => void
  onBack: () => void
  /** Fetches this line again from the OSM API. */
  onReload: () => void
  reloading: boolean
  /** The server's tags for an object before its pending edits, or undefined. */
  baseOf: (key: RefKey) => Record<string, string> | undefined
  /** Applies an edited copy of an object as an edit. The same coalesce key joins consecutive edits into one undo step. */
  onEdit: TagsFormProps['onEdit']
}

export function LineView({ line, variants, routeOpen, onOpenRoute, onCloseRoute, onChooseStop, onFocusIssue, onBack, onReload, reloading, baseOf, onEdit }: LineViewProps) {
  const [lineTab, setLineTab] = useState<LineTab>('routes')
  const [section, setSection] = useState<Section>('stations')
  const [alsoRoutes, setAlsoRoutes] = useState(true)
  const [loggedIn] = useState(() => loadToken(browserStorage('localStorage')) !== null)
  const current = variants.find((variant) => variant.id === line.id) ?? line
  const header = lineHeader(line)
  const master = masterElement(line)
  const colour = lineColour(header)
  // Network and operator values the line's routes already use, offered as suggestions.
  const suggestions: TagsFormProps['suggestions'] = {
    network: [...new Set(variants.map((route) => route.tags.network).filter((value): value is string => Boolean(value)))],
    operator: [...new Set(variants.map((route) => route.tags.operator).filter((value): value is string => Boolean(value)))],
  }

  // A line edit that changes a shared tag is applied to each route too, when the box is ticked.
  const editLine: TagsFormProps['onEdit'] = (currentElement, after, coalesce, name) => {
    onEdit(currentElement, after, coalesce, name)
    if (!alsoRoutes || master === null || currentElement.type !== 'relation' || currentElement.id !== master.id) return
    const currentTags = currentElement.tags
    const tags = after.tags
    for (const route of variants) {
      const element = routeElement(route)
      const next = { ...element.tags }
      let changed = false
      for (const key of SHARED_KEYS) {
        if ((currentTags[key] ?? '') === (tags[key] ?? '')) continue
        changed = true
        if (tags[key] === undefined) delete next[key]
        else next[key] = tags[key]
      }
      // A route keeps its own name: the master's "(master)" label is not its name.
      if (changed) onEdit(element, { ...element, tags: next }, coalesce, route.tags.name || route.tags.ref || `Relation ${route.id}`)
    }
  }

  if (!routeOpen) {
    return (
      <PanelShell
        label={displayLineName(header)}
        fill={lineTab === 'tags'}
        header={
          <PanelHeader
            back={{ label: 'Lines', onClick: onBack }}
            leading={<LineBadge colour={colour} reference={header.tags.ref || '?'} className="mt-0.5 min-w-7 text-[13px]" />}
            title={displayLineName(header)}
            subtitle={
              <span className="ui-code">
                {master ? (
                  <>
                    route_master{' '}
                    <a className="text-accent underline" href={osmLink('relation', master.id)} target="_blank" rel="noopener noreferrer">
                      {master.id}
                    </a>
                  </>
                ) : variants.length > 1 ? (
                  'No route_master'
                ) : null}
                {master || variants.length > 1 ? ' · ' : ''}
                {variants.length} route{variants.length === 1 ? '' : 's'}
              </span>
            }
            backTrailing={<ReloadButton loading={reloading} onClick={onReload} />}
            trailing={<NetworkLogo tags={header.tags} size={24} className="mt-0.5 flex-none self-center object-contain" />}
          />
        }
      >
        <div className="px-4 pt-2 pb-3">
          <Tabs value={lineTab} onValueChange={(value) => setLineTab(value as LineTab)}>
            <TabsList aria-label="Line sections">
              <TabsTrigger value="routes">
                Routes <Badge>{variants.length}</Badge>
              </TabsTrigger>
              <TabsTrigger value="tags">Tags</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        {lineTab === 'routes' && <RouteList variants={variants} onOpen={onOpenRoute} />}
        {lineTab === 'tags' &&
          (master ? (
            <div className="flex min-h-0 flex-1 flex-col">
            <MasterEditor
              master={master}
              routeCount={variants.length}
              alsoRoutes={alsoRoutes}
              onAlsoRoutesChange={setAlsoRoutes}
              base={baseOf(refKey('relation', master.id))}
              loggedIn={loggedIn}
              suggestions={suggestions}
              onEdit={editLine}
            />
            </div>
          ) : (
            <PanelMessage>This line has no route_master, so it has no tags of its own.</PanelMessage>
          ))}
      </PanelShell>
    )
  }

  const stops = (current.stops ?? []).filter((stop) => stop.name)
  const entries: TagEntry[] = Object.entries(current.tags).map(([key, value]) => ({ key, value }))
  const tagIssues = checkTags(entries)
  const structure = checkStructure(current)
  const tagProblems = {
    errors: tagIssues.errors.map((message) => ({ message })),
    warnings: tagIssues.warnings.map((message) => ({ message })),
  }
  const issueCount = structure.errors.length + structure.warnings.length + tagProblems.errors.length + tagProblems.warnings.length
  const reverse = reverseVariant(variants, current)
  const label = routeLabel(current, variants)

  return (
    <PanelShell
      label={label.text}
      fill
      header={
        <PanelHeader
          back={{ label: displayLineName(header), onClick: onCloseRoute }}
          backTrailing={<ReloadButton loading={reloading} onClick={onReload} />}
          leading={<LineBadge colour={lineColour(current)} reference={current.tags.ref || '?'} className="mt-0.5 min-w-7 text-[13px]" />}
          title={<span title={label.why}>{label.text}</span>}
          subtitle={
            <span className="ui-code">
              route {current.id} · {modeLabel(current)}
            </span>
          }
          trailing={
            <>
              {reverse && (
                <Button size="icon" variant="neutral" aria-label="Open the opposite route" title="Open the opposite route" onClick={() => onOpenRoute(reverse)}>
                  <ArrowLeftRight className="size-4" aria-hidden />
                </Button>
              )}
              <Button asChild size="icon" variant="ghost">
                <a href={osmLink('relation', current.id)} target="_blank" rel="noopener noreferrer" aria-label="Open route in OSM" title="Open route in OSM">
                  <ExternalLink className="size-4" aria-hidden />
                </a>
              </Button>
            </>
          }
        />
      }
    >
      <div className="px-4 pt-2 pb-3">
        <Tabs value={section} onValueChange={(value) => setSection(value as Section)}>
          <TabsList aria-label="Route sections">
            <TabsTrigger value="stations">
              Stops <Badge>{stops.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="tags">Tags</TabsTrigger>
            <TabsTrigger value="issues">
              Issues {issueCount > 0 && <Badge variant="warning">{issueCount}</Badge>}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {section === 'stations' && <StationsSection stops={stops} variants={variants} current={current} onChooseStop={onChooseStop} />}
      {section === 'tags' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <TagsForm key={current.id} element={routeElement(current)} base={baseOf(refKey('relation', current.id))} set={ROUTE_SET} loggedIn={loggedIn} label="" suggestions={suggestions} onEdit={onEdit} />
        </div>
      )}
      {section === 'issues' && <IssuesSection structure={structure} tags={tagProblems} onOpen={(issue) => issue.at && onFocusIssue(issue.at)} />}
    </PanelShell>
  )
}
